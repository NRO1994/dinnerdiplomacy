"""Router für History-Endpunkte."""

from fastapi import APIRouter, HTTPException

from app.models.schemas import Historie, HistorieWoche
from app.services import storage

router = APIRouter(prefix="/api/history", tags=["history"])


@router.get("", response_model=Historie)
async def get_history():
    """Lädt die Wochenhistorie."""
    return storage.load_historie()


@router.put("/{kalenderwoche}", response_model=Historie)
async def update_week(kalenderwoche: str, woche: HistorieWoche):
    """Aktualisiert oder fügt eine Woche hinzu."""
    historie = storage.load_historie()

    # Suche nach existierender Woche
    found = False
    for i, w in enumerate(historie.wochen):
        if w.kalenderwoche == kalenderwoche:
            historie.wochen[i] = woche
            found = True
            break

    if not found:
        historie.wochen.append(woche)

    storage.save_historie(historie)
    return historie


@router.delete("/{kalenderwoche}")
async def delete_week(kalenderwoche: str):
    """Löscht eine Woche aus der Historie."""
    historie = storage.load_historie()
    original_len = len(historie.wochen)
    historie.wochen = [w for w in historie.wochen if w.kalenderwoche != kalenderwoche]

    if len(historie.wochen) == original_len:
        raise HTTPException(status_code=404, detail="Kalenderwoche nicht gefunden")

    storage.save_historie(historie)
    return {"success": True}
