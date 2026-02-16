"""Router für Profil-Endpunkte."""

from fastapi import APIRouter

from app.models.schemas import Profil
from app.services import storage

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("", response_model=Profil)
async def get_profile():
    """Lädt das Familienprofil."""
    return storage.load_profil()


@router.put("", response_model=Profil)
async def update_profile(profil: Profil):
    """Aktualisiert das Familienprofil."""
    storage.save_profil(profil)
    return profil
