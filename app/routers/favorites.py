"""Router für Favorites (Hits & Misses) Endpunkte."""

from fastapi import APIRouter, HTTPException

from app.models.schemas import Favorites, FavoriteEintrag
from app.services import storage

router = APIRouter(prefix="/api/favorites", tags=["favorites"])


@router.get("", response_model=Favorites)
async def get_favorites():
    """Lädt Hits & Misses."""
    return storage.load_favorites()


@router.post("/hit", response_model=Favorites)
async def add_hit(eintrag: FavoriteEintrag):
    """Fügt ein Gericht als Hit hinzu."""
    favorites = storage.load_favorites()

    # Prüfen ob schon vorhanden
    existing = [h for h in favorites.hits if h.name == eintrag.name]
    if not existing:
        favorites.hits.append(eintrag)

    # Aus Misses entfernen falls vorhanden
    favorites.misses = [m for m in favorites.misses if m.name != eintrag.name]

    storage.save_favorites(favorites)
    return favorites


@router.post("/miss", response_model=Favorites)
async def add_miss(eintrag: FavoriteEintrag):
    """Fügt ein Gericht als Miss hinzu."""
    favorites = storage.load_favorites()

    # Prüfen ob schon vorhanden
    existing = [m for m in favorites.misses if m.name == eintrag.name]
    if not existing:
        favorites.misses.append(eintrag)

    # Aus Hits entfernen falls vorhanden
    favorites.hits = [h for h in favorites.hits if h.name != eintrag.name]

    storage.save_favorites(favorites)
    return favorites


@router.delete("/hit/{name}")
async def delete_hit(name: str):
    """Entfernt einen Hit."""
    favorites = storage.load_favorites()
    original_len = len(favorites.hits)
    favorites.hits = [h for h in favorites.hits if h.name != name]

    if len(favorites.hits) == original_len:
        raise HTTPException(status_code=404, detail="Hit nicht gefunden")

    storage.save_favorites(favorites)
    return {"success": True}


@router.delete("/miss/{name}")
async def delete_miss(name: str):
    """Entfernt einen Miss."""
    favorites = storage.load_favorites()
    original_len = len(favorites.misses)
    favorites.misses = [m for m in favorites.misses if m.name != name]

    if len(favorites.misses) == original_len:
        raise HTTPException(status_code=404, detail="Miss nicht gefunden")

    storage.save_favorites(favorites)
    return {"success": True}
