"""Storage-Service: JSON-Dateien lesen und schreiben."""

import json
from pathlib import Path
from typing import TypeVar, Type

from pydantic import BaseModel

from app.models.schemas import (
    Profil,
    Historie,
    Favorites,
    Wochenplan,
    Person,
)

T = TypeVar("T", bound=BaseModel)

# Basis-Pfad für Daten
DATA_DIR = Path(__file__).parent.parent.parent / "data"


def ensure_data_dir() -> None:
    """Stellt sicher, dass das Datenverzeichnis existiert."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)


def read_json_file(filename: str, model: Type[T], default: T) -> T:
    """Liest eine JSON-Datei und parst sie in ein Pydantic-Modell."""
    filepath = DATA_DIR / filename
    if not filepath.exists():
        return default

    with open(filepath, "r", encoding="utf-8") as f:
        data = json.load(f)

    return model.model_validate(data)


def write_json_file(filename: str, data: BaseModel) -> None:
    """Schreibt ein Pydantic-Modell als JSON-Datei."""
    ensure_data_dir()
    filepath = DATA_DIR / filename

    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(data.model_dump(), f, ensure_ascii=False, indent=2)


# === Profil ===

def get_default_profil() -> Profil:
    """Erstellt ein Standard-Profil."""
    return Profil(
        personen=[
            Person(name="Erwachsener 1"),
            Person(name="Erwachsener 2"),
            Person(name="Kind", alter=3, besonderheiten="Kleinkind"),
        ],
        ernaehrung="vegetarisch",
        allergien=[],
        unvertraeglichkeiten=[],
        abneigungen=[],
        vorlieben=["schnelle Gerichte", "One-Pot-Gerichte"],
        kuechenausstattung=["Backofen", "Herd", "Mixer"],
    )


def load_profil() -> Profil:
    """Lädt das Familienprofil."""
    return read_json_file("profile.json", Profil, get_default_profil())


def save_profil(profil: Profil) -> None:
    """Speichert das Familienprofil."""
    write_json_file("profile.json", profil)


# === Historie ===

def load_historie() -> Historie:
    """Lädt die Wochenhistorie."""
    return read_json_file("history.json", Historie, Historie())


def save_historie(historie: Historie) -> None:
    """Speichert die Wochenhistorie."""
    # Nur die letzten 3 Wochen behalten
    historie.wochen = historie.wochen[-3:]
    write_json_file("history.json", historie)


# === Favorites ===

def load_favorites() -> Favorites:
    """Lädt Hits & Misses."""
    return read_json_file("favorites.json", Favorites, Favorites())


def save_favorites(favorites: Favorites) -> None:
    """Speichert Hits & Misses."""
    write_json_file("favorites.json", favorites)


# === Aktueller Plan ===

def load_current_plan() -> Wochenplan | None:
    """Lädt den aktuellen Wochenplan."""
    filepath = DATA_DIR / "current_plan.json"
    if not filepath.exists():
        return None

    with open(filepath, "r", encoding="utf-8") as f:
        data = json.load(f)

    return Wochenplan.model_validate(data)


def save_current_plan(plan: Wochenplan) -> None:
    """Speichert den aktuellen Wochenplan."""
    write_json_file("current_plan.json", plan)


# === Initialisierung ===

def init_data_files() -> None:
    """Initialisiert die Datendateien mit Defaults, falls sie nicht existieren."""
    ensure_data_dir()

    if not (DATA_DIR / "profile.json").exists():
        save_profil(get_default_profil())

    if not (DATA_DIR / "history.json").exists():
        save_historie(Historie())

    if not (DATA_DIR / "favorites.json").exists():
        save_favorites(Favorites())
