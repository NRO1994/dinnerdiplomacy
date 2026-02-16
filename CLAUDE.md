# Familienküche – Wöchentlicher Ernährungsplaner

## Projektübersicht

Eine Self-Hosted Webapp auf einem Raspberry Pi, die im Heimnetzwerk läuft. Sie ermöglicht allen Haushaltsmitgliedern, 
über den Browser einen wöchentlichen vegetarischen Abendessen-Plan zu erstellen – gesteuert durch die Anthropic API. 
Die App ist als PWA offline-fähig, damit die Einkaufsliste auch unterwegs im Supermarkt nutzbar ist.

## Architektur

```
Browser (Handy/Tablet/PC im WLAN)
    ↕ HTTP
FastAPI-Server auf Raspberry Pi (Port 8080)
    ↕ HTTPS
Anthropic Messages API (claude-sonnet-4-5-20250929)
```

### Technologie-Stack

| Komponente | Technologie |
|---|---|
| Backend | Python 3.11+, FastAPI, uvicorn |
| Frontend | Vanilla HTML/CSS/JS als PWA (kein Build-Prozess) |
| Datenhaltung | JSON-Dateien im Dateisystem |
| LLM-Anbindung | Anthropic Python SDK (`anthropic`) |
| Deployment | systemd-Service auf Raspberry Pi OS |

### Warum diese Entscheidungen

- **FastAPI** statt Flask: Async-Support für API-Calls, automatische OpenAPI-Docs, Type Hints.
- **Vanilla JS** statt React/Vue: Kein Build-Step, kein Node.js auf dem Pi nötig, minimaler Footprint.
- **JSON-Dateien** statt SQLite: Die Datenmenge ist trivial (<100 Einträge), ACID-Garantien unnötig. Einfacher zu debuggen und zu sichern.
- **PWA** statt Native App: Läuft auf jedem Gerät mit Browser, Offline-Cache für Einkaufsliste, installierbar auf Homescreen.
- **Sonnet** statt Opus: Für strukturierte Rezeptausgabe mehr als ausreichend, deutlich günstiger (~$0.03/Anfrage).

## Datenmodell

Alle Daten liegen unter `data/`.

### `data/profile.json` – Stabiles Familienprofil

Gibt das Basisprofil der Familie an.

### `data/history.json` – Rollierende Wochenhistorie

Speichert die Gerichte der letzten 3 Wochen. Ältere Einträge werden automatisch entfernt.

```json
{
  "wochen": [
    {
      "kalenderwoche": "2026-W08",
      "gerichte": [
        {"tag": "Mo", "name": "Kartoffel-Spinat-Auflauf", "bewertung": "gut"},
        {"tag": "Di", "name": "Pasta Arrabiata", "bewertung": null},
        ...
      ]
    }
  ]
}
```

### `data/favorites.json` – Hits & Misses

```json
{
  "hits": [
    {"name": "Gemüse-Curry mit Kokosmilch", "notiz": "Kind hat alles aufgegessen"}
  ],
  "misses": [
    {"name": "Tofu-Scramble", "notiz": "Konsistenz kam nicht gut an"}
  ]
}
```

### `data/current_plan.json` – Aktueller Wochenplan

Wird bei jeder Neugenerierung überschrieben. Struktur entspricht dem Claude JSON-Output (siehe unten).

## Claude API – Prompt-Aufbau und JSON-Schema

### Prompt-Konstruktion

Der Server baut den Prompt dynamisch aus den JSON-Daten zusammen. Der Prompt hat folgende Struktur:

```
System-Prompt:
  "Du bist ein Ernährungsplaner für eine vegetarische Familie. 
   Antworte ausschließlich mit validem JSON nach dem vorgegebenen Schema.
   Keine Erklärungen, kein Markdown, nur JSON."

User-Prompt (zusammengebaut aus den Daten):
  1. Familienprofil (aus profile.json)
  2. Gerichte der letzten Wochen (aus history.json) 
  3. Hits & Misses (aus favorites.json)
  4. Besonderheiten dieser Woche (vom User-Input)
  5. Ausgabe-Schema (siehe unten)
  6. Haltbarkeitshinweis: "Plane Gerichte mit leicht verderblichen Zutaten 
     (frischer Spinat, Champignons) in der ersten Wochenhälfte."
```

### Erwartetes JSON-Output-Schema von Claude

```json
{
  "wochenplan": [
    {
      "tag": "Montag",
      "gericht": {
        "name": "Kartoffel-Spinat-Auflauf",
        "dauer_minuten": 35,
        "schwierigkeit": "einfach",
        "zutaten": [
          {"name": "Kartoffeln", "menge": 600, "einheit": "g", "kategorie": "obst_gemuese"},
          {"name": "Blattspinat", "menge": 200, "einheit": "g", "kategorie": "obst_gemuese"},
          {"name": "Sahne", "menge": 200, "einheit": "ml", "kategorie": "kuehlregal"},
          {"name": "Gouda gerieben", "menge": 100, "einheit": "g", "kategorie": "kuehlregal"}
        ],
        "schritte": [
          "Kartoffeln schälen und in dünne Scheiben schneiden.",
          "Spinat auftauen und ausdrücken.",
          "Kartoffeln und Spinat schichten, Sahne darüber gießen.",
          "Mit Käse bestreuen, bei 200°C 25 Minuten backen."
        ],
        "kleinkind_tipp": "Für das Kleinkind etwas abkühlen lassen, Stücke sind weich und gut greifbar."
      }
    }
  ],
  "einkaufsliste": {
    "obst_gemuese": [
      {"name": "Kartoffeln", "menge": 1.5, "einheit": "kg"},
      {"name": "Blattspinat", "menge": 400, "einheit": "g"}
    ],
    "kuehlregal": [
      {"name": "Sahne", "menge": 2, "einheit": "Becher"}
    ],
    "trockenware": [
      {"name": "Spaghetti", "menge": 500, "einheit": "g"}
    ],
    "sonstiges": []
  }
}
```

**Wichtig:** Der Server sollte die Einkaufsliste zusätzlich serverseitig validieren und Duplikate zusammenführen (z.B. wenn Kartoffeln in mehreren Gerichten vorkommen). Claude liefert die Einkaufsliste bereits aggregiert, aber eine serverseitige Prüfung macht das System robuster.

### API-Aufruf

```python
import anthropic
import json

client = anthropic.Anthropic()  # API-Key aus ANTHROPIC_API_KEY env var

message = client.messages.create(
    model="claude-sonnet-4-5-20250929",
    max_tokens=4096,
    messages=[
        {"role": "user", "content": prompt}
    ],
    system=system_prompt
)

# Response parsen
response_text = message.content[0].text
plan = json.loads(response_text)
```

### Fehlerbehandlung

- JSON-Parse-Fehler: Einmal automatisch retrien mit expliziterem Schema-Hinweis
- API-Timeout: 60 Sekunden Timeout, dann Fehlermeldung im Frontend
- Rate Limit: Für eine Anfrage pro Woche irrelevant, aber trotzdem Retry mit Backoff implementieren

## Backend – API-Endpunkte

### FastAPI-Struktur

```
app/
├── main.py              # FastAPI app, uvicorn startup
├── routers/
│   ├── plan.py          # Wochenplan-Endpunkte
│   ├── profile.py       # Profil-CRUD
│   ├── history.py       # Wochen-Historie
│   └── favorites.py     # Hits & Misses
├── services/
│   ├── claude.py        # Prompt-Bau + API-Aufruf
│   ├── shopping.py      # Einkaufslisten-Aggregation
│   └── storage.py       # JSON-Datei lesen/schreiben
├── models/
│   └── schemas.py       # Pydantic-Modelle für alle Datenstrukturen
└── static/              # Frontend-Dateien (PWA)
    ├── index.html
    ├── app.js
    ├── style.css
    ├── manifest.json
    └── sw.js            # Service Worker für Offline-Cache
```

### Endpunkte

```
GET  /api/plan              → Aktuellen Wochenplan laden
POST /api/plan/generate     → Neuen Plan generieren (Body: {besonderheiten: string})
POST /api/plan/confirm      → Plan bestätigen → wird in Historie übernommen

GET  /api/profile           → Profil laden
PUT  /api/profile           → Profil aktualisieren

GET  /api/history           → Wochen-Historie laden
PUT  /api/history/{kw}      → Woche manuell nachtragen oder korrigieren

GET  /api/favorites         → Hits & Misses laden
POST /api/favorites/hit     → Gericht als Hit markieren
POST /api/favorites/miss    → Gericht als Miss markieren
DELETE /api/favorites/{id}  → Eintrag entfernen

GET  /                      → Frontend (static files)
```

## Frontend – PWA-Konzept

### Ansichten

#### 1. Hauptseite „Diese Woche" (Startseite)

- Zeigt den aktuellen Wochenplan als Karten-Grid (7 Karten, eine pro Tag)
- Jede Karte zeigt: Gerichtname, Zubereitungszeit, kleine Vorschau der Zutaten
- Tap auf Karte → öffnet Rezept-Detailansicht
- Button unten: „Einkaufsliste anzeigen"
- Wenn kein Plan existiert: CTA „Wochenplan erstellen"

#### 2. Rezept-Detailansicht

- Gerichtname, Zubereitungszeit, Schwierigkeit
- Zutatenliste
- Zubereitungsschritte als nummerierte Liste (Schritte können abgehakt werden – hilfreich beim Kochen)
- Kleinkind-Tipp in hervorgehobener Box
- Daumen-hoch / Daumen-runter Buttons → speichert in Favorites

#### 3. Einkaufsliste

- Gruppiert nach Kategorie (Obst & Gemüse, Kühlregal, Trockenware, Sonstiges)
- Jeder Eintrag ist als Checkbox abhakbar
- **Offline-fähig:** Diese Ansicht wird vom Service Worker gecacht. Sobald die Liste einmal geladen wurde, funktioniert sie auch ohne Netzwerk (im Supermarkt).
- Checkbox-State wird in localStorage gehalten (reicht, da kurzlebig)

#### 4. Neue Woche planen

- Formular mit:
  - Rückblick letzte Woche: Vorausgefüllt mit den Gerichten des letzten Plans. Pro Tag: Checkbox „haben wir gekocht" + optionales Freitextfeld „stattdessen gekocht: ___"
  - Besonderheiten: Freitextfeld („Mittwoch sind wir eingeladen", „bitte 1x Pizza", „stressige Woche, nur schnelle Gerichte")
- Button „Plan erstellen" → zeigt Ladeindikator (15-30 Sek.) → zeigt neuen Plan
- Neuer Plan kann verworfen oder bestätigt werden

#### 5. Profil bearbeiten

- Übersichtliche Formulare für alle Profil-Felder
- Vorlieben als editierbare Tag-Listen (+ Button zum Hinzufügen, × zum Entfernen)
- Hits & Misses Liste mit Lösch-Option
- Wird selten gebraucht, muss nicht schön sein, nur funktional

### PWA-Konfiguration

#### manifest.json

```json
{
  "name": "Familienküche",
  "short_name": "Kochen",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#4a7c59",
  "icons": [
    {"src": "/static/icon-192.png", "sizes": "192x192", "type": "image/png"},
    {"src": "/static/icon-512.png", "sizes": "512x512", "type": "image/png"}
  ]
}
```

#### Service Worker Strategie

- **Precache:** App-Shell (HTML, CSS, JS, Icons)
- **Runtime Cache:** `/api/plan` Response – Network-first, Fallback auf Cache. Damit ist der aktuelle Plan + Einkaufsliste auch offline verfügbar.
- **Kein Offline-Cache** für: `/api/plan/generate` (braucht API-Zugriff), `/api/profile` (nur im WLAN relevant)

## Design-Richtlinien

- **Mobile-First.** Die häufigste Nutzung ist am Handy: Einkaufen im Supermarkt, Kochen in der Küche.
- **Große Touch-Targets.** Mindestens 48x48px für alle interaktiven Elemente.
- **Farbschema:** Warme, natürliche Farbtöne. Primärfarbe: gedämpftes Grün (#4a7c59). Keine grellen Farben.
- **Typografie:** System-Font-Stack, große Schrift für Rezeptschritte (beim Kochen lesbar auf Abstand).
- **Wenig UI-Elemente.** Die App soll sich anfühlen wie eine Notiz, nicht wie ein Dashboard.
- **Kein Login.** Alle im Heimnetzwerk können zugreifen. Es gibt nur einen gemeinsamen Familien-Datenbestand.

## Deployment auf dem Raspberry Pi

### Voraussetzungen

- Raspberry Pi (3B+ oder neuer) mit Raspberry Pi OS
- Python 3.11+
- Internetzugang (für Anthropic API)
- Feste lokale IP oder `raspberrypi.local` via mDNS

### Setup-Schritte

```bash
# 1. Projektverzeichnis
mkdir -p /opt/familienkueche
cd /opt/familienkueche

# 2. Virtual Environment
python3 -m venv venv
source venv/bin/activate

# 3. Dependencies
pip install fastapi uvicorn anthropic

# 4. Umgebungsvariable für API-Key
echo 'ANTHROPIC_API_KEY=sk-ant-...' > .env

# 5. Datenverzeichnis initialisieren
mkdir -p data
# profile.json, history.json, favorites.json mit Defaults anlegen

# 6. Server starten (zum Testen)
uvicorn app.main:app --host 0.0.0.0 --port 8080
```

### systemd-Service

```ini
# /etc/systemd/system/familienkueche.service
[Unit]
Description=Familienküche Meal Planner
After=network.target

[Service]
Type=simple
User=pi
WorkingDirectory=/opt/familienkueche
EnvironmentFile=/opt/familienkueche/.env
ExecStart=/opt/familienkueche/venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8080
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable familienkueche
sudo systemctl start familienkueche
```

### Erreichbarkeit

- Im Heimnetz: `http://raspberrypi.local:8080` oder `http://<pi-ip>:8080`
- Auf dem Handy: Seite öffnen → „Zum Homescreen hinzufügen" → App-Icon erscheint

## API-Kosten

- ~2.500 Input-Tokens + ~3.500 Output-Tokens pro Anfrage
- Sonnet 4.5: $3/M Input, $15/M Output
- **~$0.06 pro Wochenplan**
- **~$3 pro Jahr** bei wöchentlicher Nutzung

## Implementierungsreihenfolge

### Phase 1 – MVP (Ziel: lauffähiger Prototyp)

1. Pydantic-Modelle für alle Datenstrukturen (`models/schemas.py`)
2. Storage-Service: JSON-Dateien lesen/schreiben (`services/storage.py`)
3. Claude-Service: Prompt bauen + API-Call + JSON parsen (`services/claude.py`)
4. Plan-Router: `GET /api/plan` + `POST /api/plan/generate` (`routers/plan.py`)
5. Minimales Frontend: Plan anzeigen + „Generieren"-Button
6. Testen: Erster echter Wochenplan

### Phase 2 – Vollständiges Frontend

7. Einkaufsliste als abhakbare Liste mit Offline-Support (Service Worker)
8. Rezept-Detailansicht
9. „Neue Woche planen"-Formular mit Rückblick-Eingabe
10. Bestätigungs-Flow: Plan annehmen → in Historie übernehmen

### Phase 3 – Profil & Feedback

11. Profil-Editor im Frontend
12. Hits & Misses: Daumen-hoch/runter pro Gericht
13. History-Verwaltung (letzte 3 Wochen anzeigen/korrigieren)

### Phase 4 – Polish

14. PWA-Icons und Manifest finalisieren
15. Design-Feinschliff (responsive, Touch-optimiert)
16. Fehlerbehandlung und Edge-Cases (API-Fehler, leeres Profil, etc.)
17. systemd-Service einrichten

## Hinweise für Claude Code

- **Keine externen Frontend-Frameworks.** Vanilla JS, kein npm, kein Bundler.
- **Python-Typing konsequent nutzen.** Alle Funktionen mit Type Hints, alle Datenstrukturen als Pydantic-Modelle.
- **Fehlerbehandlung:** Jeder API-Call an Claude muss in try/except stehen. JSON-Parse-Fehler sollen einen automatischen Retry auslösen.
- **Prompt-Template:** Als separate Textdatei oder als Jinja2-Template, nicht als f-String im Code. Das macht Prompt-Iterationen einfacher.
- **Deutsche UI:** Alle Labels, Buttons, Texte im Frontend auf Deutsch.
- **Kein Over-Engineering:** Das ist ein Familienprojekt, keine Enterprise-App. Einfachheit > Abstraktion.
