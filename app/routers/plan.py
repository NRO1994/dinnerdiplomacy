"""Router für Wochenplan-Endpunkte."""

import logging
from datetime import datetime

from fastapi import APIRouter, HTTPException

from app.models.schemas import (
    Wochenplan,
    GeneratePlanRequest,
    GeneratePlanResponse,
    ConfirmPlanRequest,
    LetzteWocheResponse,
    RueckblickTag,
    HistorieWoche,
    HistorieGericht,
)
from app.services import storage, claude

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/plan", tags=["plan"])


@router.get("", response_model=Wochenplan | None)
async def get_plan():
    """Lädt den aktuellen Wochenplan."""
    plan = storage.load_current_plan()
    if plan is None:
        raise HTTPException(status_code=404, detail="Kein Wochenplan vorhanden")
    return plan


@router.get("/letzte-woche", response_model=LetzteWocheResponse)
async def get_letzte_woche():
    """Lädt die Gerichte der letzten Woche für den Rückblick."""
    plan = storage.load_current_plan()
    if plan is None:
        return LetzteWocheResponse()

    # Aktuelle Kalenderwoche ermitteln
    today = datetime.now()
    kw = today.strftime("%G-W%V")

    gerichte = [
        RueckblickTag(
            tag=tp.tag,
            geplant=tp.gericht.name,
            gekocht=True,
            stattdessen=None,
        )
        for tp in plan.wochenplan
    ]

    return LetzteWocheResponse(kalenderwoche=kw, gerichte=gerichte)


@router.post("/generate", response_model=GeneratePlanResponse)
async def generate_plan(request: GeneratePlanRequest):
    """Generiert einen neuen Wochenplan."""
    try:
        logger.info("Generiere neuen Wochenplan...")

        # Rückblick in Besonderheiten einbauen
        besonderheiten = request.besonderheiten
        if request.rueckblick:
            rueckblick_text = "\n\nRückblick letzte Woche:"
            for r in request.rueckblick:
                if r.gekocht:
                    rueckblick_text += f"\n- {r.tag}: {r.geplant} (gekocht)"
                elif r.stattdessen:
                    rueckblick_text += f"\n- {r.tag}: statt {r.geplant} → {r.stattdessen}"
                else:
                    rueckblick_text += f"\n- {r.tag}: {r.geplant} (nicht gekocht)"
            besonderheiten += rueckblick_text

        plan = claude.generate_plan(besonderheiten)
        logger.info("Wochenplan erfolgreich generiert")
        return GeneratePlanResponse(success=True, plan=plan)
    except RuntimeError as e:
        logger.error("Fehler bei Wochenplan-Generierung: %s", e)
        return GeneratePlanResponse(success=False, error=str(e))
    except Exception as e:
        logger.exception("Unerwarteter Fehler bei Wochenplan-Generierung")
        return GeneratePlanResponse(success=False, error=f"Unerwarteter Fehler: {e}")


@router.post("/confirm")
async def confirm_plan(request: ConfirmPlanRequest = None):
    """Bestätigt den aktuellen Plan und übernimmt ihn in die Historie."""
    plan = storage.load_current_plan()
    if plan is None:
        raise HTTPException(status_code=404, detail="Kein Wochenplan vorhanden")

    # Aktuelle Kalenderwoche ermitteln
    today = datetime.now()
    kw = today.strftime("%G-W%V")

    # Gerichte für Historie extrahieren
    tag_kurz = {"Montag": "Mo", "Dienstag": "Di", "Mittwoch": "Mi",
                "Donnerstag": "Do", "Freitag": "Fr", "Samstag": "Sa", "Sonntag": "So"}

    # Rückblick-Daten verarbeiten (falls vorhanden)
    rueckblick_map = {}
    if request and request.rueckblick:
        for r in request.rueckblick:
            tag_k = tag_kurz.get(r.tag, r.tag[:2])
            if r.gekocht:
                rueckblick_map[tag_k] = (r.geplant, None)
            elif r.stattdessen:
                rueckblick_map[tag_k] = (r.stattdessen, "ersetzt")
            else:
                rueckblick_map[tag_k] = (r.geplant, "nicht gekocht")

    gerichte = []
    for tp in plan.wochenplan:
        tag_k = tag_kurz.get(tp.tag, tp.tag[:2])
        if tag_k in rueckblick_map:
            name, bewertung = rueckblick_map[tag_k]
            gerichte.append(HistorieGericht(tag=tag_k, name=name, bewertung=bewertung))
        else:
            gerichte.append(HistorieGericht(
                tag=tag_k,
                name=tp.gericht.name,
                bewertung=None,
            ))

    # In Historie einfügen
    historie = storage.load_historie()

    # Prüfen ob KW schon existiert
    existing_kw = [w for w in historie.wochen if w.kalenderwoche == kw]
    if existing_kw:
        # Aktualisieren
        existing_kw[0].gerichte = gerichte
    else:
        # Neu hinzufügen
        historie.wochen.append(HistorieWoche(kalenderwoche=kw, gerichte=gerichte))

    storage.save_historie(historie)

    return {"success": True, "kalenderwoche": kw}
