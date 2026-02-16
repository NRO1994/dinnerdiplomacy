"""FastAPI App - Familienküche Wochenplaner."""

import logging
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from app.routers import plan, profile, favorites, history
from app.services import storage

# Logging konfigurieren
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

# FastAPI App
app = FastAPI(
    title="Familienküche",
    description="Wöchentlicher vegetarischer Ernährungsplaner",
    version="0.1.0",
)

# Static Files
STATIC_DIR = Path(__file__).parent / "static"
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# Router einbinden
app.include_router(plan.router)
app.include_router(profile.router)
app.include_router(favorites.router)
app.include_router(history.router)


@app.on_event("startup")
async def startup_event():
    """Initialisierung beim Start."""
    logger.info("Familienküche startet...")
    storage.init_data_files()
    logger.info("Datendateien initialisiert")


@app.get("/")
async def root():
    """Liefert die Frontend-Startseite."""
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/manifest.json")
async def manifest():
    """Liefert das PWA-Manifest."""
    return FileResponse(STATIC_DIR / "manifest.json")


@app.get("/sw.js")
async def service_worker():
    """Liefert den Service Worker."""
    return FileResponse(STATIC_DIR / "sw.js", media_type="application/javascript")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8080)
