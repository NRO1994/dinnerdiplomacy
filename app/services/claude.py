"""Claude-Service: Prompt-Bau und API-Aufruf."""

import json
import logging

import anthropic

from app.models.schemas import Profil, Historie, Favorites, Wochenplan
from app.services import storage

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """Du bist ein Ernährungsplaner für eine vegetarische Familie.
Antworte ausschließlich mit validem JSON nach dem vorgegebenen Schema.
Keine Erklärungen, kein Markdown, nur JSON."""

OUTPUT_SCHEMA = """{
  "wochenplan": [
    {
      "tag": "Montag",
      "gericht": {
        "name": "Gerichtname",
        "dauer_minuten": 30,
        "schwierigkeit": "einfach",
        "zutaten": [
          {"name": "Zutat", "menge": 500, "einheit": "g", "kategorie": "obst_gemuese"}
        ],
        "schritte": ["Schritt 1", "Schritt 2"],
        "kleinkind_tipp": "Tipp für Kleinkinder"
      }
    }
  ],
  "einkaufsliste": {
    "obst_gemuese": [{"name": "Zutat", "menge": 1, "einheit": "kg"}],
    "kuehlregal": [],
    "trockenware": [],
    "sonstiges": []
  }
}"""


def build_prompt(
    profil: Profil,
    historie: Historie,
    favorites: Favorites,
    besonderheiten: str = "",
) -> str:
    """Baut den User-Prompt aus den Daten zusammen."""
    parts = []

    # 1. Familienprofil
    parts.append("## Familienprofil\n")
    parts.append(f"Ernährung: {profil.ernaehrung}")
    parts.append(f"Personen: {len(profil.personen)}")
    for person in profil.personen:
        info = f"- {person.name}"
        if person.alter:
            info += f" ({person.alter} Jahre)"
        if person.besonderheiten:
            info += f": {person.besonderheiten}"
        parts.append(info)

    if profil.allergien:
        parts.append(f"Allergien: {', '.join(profil.allergien)}")
    if profil.unvertraeglichkeiten:
        parts.append(f"Unverträglichkeiten: {', '.join(profil.unvertraeglichkeiten)}")
    if profil.abneigungen:
        parts.append(f"Abneigungen: {', '.join(profil.abneigungen)}")
    if profil.vorlieben:
        parts.append(f"Vorlieben: {', '.join(profil.vorlieben)}")

    # 2. Gerichte der letzten Wochen
    if historie.wochen:
        parts.append("\n## Gerichte der letzten Wochen")
        parts.append("(Bitte KEINE Wiederholungen dieser Gerichte)")
        for woche in historie.wochen:
            parts.append(f"\n{woche.kalenderwoche}:")
            for gericht in woche.gerichte:
                bewertung = f" ({gericht.bewertung})" if gericht.bewertung else ""
                parts.append(f"- {gericht.tag}: {gericht.name}{bewertung}")

    # 3. Hits & Misses
    if favorites.hits or favorites.misses:
        parts.append("\n## Bewertete Gerichte")
        if favorites.hits:
            parts.append("\nHits (diese gerne wieder):")
            for hit in favorites.hits:
                notiz = f" - {hit.notiz}" if hit.notiz else ""
                parts.append(f"- {hit.name}{notiz}")
        if favorites.misses:
            parts.append("\nMisses (diese NICHT wieder):")
            for miss in favorites.misses:
                notiz = f" - {miss.notiz}" if miss.notiz else ""
                parts.append(f"- {miss.name}{notiz}")

    # 4. Besonderheiten dieser Woche
    if besonderheiten:
        parts.append(f"\n## Besonderheiten diese Woche\n{besonderheiten}")

    # 5. Ausgabe-Schema
    parts.append("\n## Ausgabe-Format")
    parts.append("Antworte mit einem JSON-Objekt in exakt diesem Format:")
    parts.append(OUTPUT_SCHEMA)

    # 6. Haltbarkeitshinweis
    parts.append("\n## Wichtige Hinweise")
    parts.append(
        "- Plane Gerichte mit leicht verderblichen Zutaten "
        "(frischer Spinat, Champignons) in der ersten Wochenhälfte (Mo-Mi)."
    )
    parts.append("- Erstelle genau 7 Gerichte für Mo-So.")
    parts.append("- Die Einkaufsliste soll alle Zutaten aggregiert enthalten.")
    parts.append("- Kategorien: obst_gemuese, kuehlregal, trockenware, sonstiges")

    return "\n".join(parts)


def generate_plan(besonderheiten: str = "") -> Wochenplan:
    """Generiert einen neuen Wochenplan via Claude API."""
    # Daten laden
    profil = storage.load_profil()
    historie = storage.load_historie()
    favorites = storage.load_favorites()

    # Prompt bauen
    prompt = build_prompt(profil, historie, favorites, besonderheiten)
    logger.info("Prompt erstellt (%d Zeichen)", len(prompt))

    # API-Aufruf
    client = anthropic.Anthropic()

    max_retries = 2
    last_error = None

    for attempt in range(max_retries):
        try:
            message = client.messages.create(
                model="claude-sonnet-4-5-20250929",
                max_tokens=4096,
                system=SYSTEM_PROMPT,
                messages=[{"role": "user", "content": prompt}],
            )

            response_text = message.content[0].text
            logger.info("API-Response erhalten (%d Zeichen)", len(response_text))

            # JSON parsen
            plan_data = json.loads(response_text)
            plan = Wochenplan.model_validate(plan_data)

            # Einkaufsliste validieren und Duplikate zusammenführen
            plan = aggregate_shopping_list(plan)

            # Plan speichern
            storage.save_current_plan(plan)

            return plan

        except json.JSONDecodeError as e:
            last_error = f"JSON-Parse-Fehler: {e}"
            logger.warning(
                "JSON-Parse-Fehler (Versuch %d/%d): %s",
                attempt + 1,
                max_retries,
                e,
            )
            # Bei Retry: Expliziterer Hinweis im Prompt
            if attempt == 0:
                prompt += (
                    "\n\nWICHTIG: Antworte NUR mit validem JSON. "
                    "Keine Erklärungen, keine Markdown-Codeblöcke."
                )

        except anthropic.APIError as e:
            last_error = f"API-Fehler: {e}"
            logger.error("Anthropic API-Fehler: %s", e)
            raise RuntimeError(f"Anthropic API-Fehler: {e}") from e

    raise RuntimeError(f"Wochenplan-Generierung fehlgeschlagen: {last_error}")


def aggregate_shopping_list(plan: Wochenplan) -> Wochenplan:
    """Aggregiert Duplikate in der Einkaufsliste."""
    from collections import defaultdict
    from app.models.schemas import EinkaufsItem

    # Pro Kategorie: {name: {einheit: menge}}
    aggregated: dict[str, dict[str, dict[str, float]]] = {
        "obst_gemuese": defaultdict(lambda: defaultdict(float)),
        "kuehlregal": defaultdict(lambda: defaultdict(float)),
        "trockenware": defaultdict(lambda: defaultdict(float)),
        "sonstiges": defaultdict(lambda: defaultdict(float)),
    }

    # Bestehende Liste aggregieren
    for kategorie in ["obst_gemuese", "kuehlregal", "trockenware", "sonstiges"]:
        items = getattr(plan.einkaufsliste, kategorie)
        for item in items:
            aggregated[kategorie][item.name][item.einheit] += item.menge

    # Zurück in Listen konvertieren
    for kategorie in aggregated:
        new_items = []
        for name, einheiten in aggregated[kategorie].items():
            for einheit, menge in einheiten.items():
                new_items.append(EinkaufsItem(name=name, menge=menge, einheit=einheit))
        setattr(plan.einkaufsliste, kategorie, new_items)

    return plan
