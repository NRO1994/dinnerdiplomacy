"""Pydantic-Modelle für alle Datenstrukturen."""

from typing import Optional
from pydantic import BaseModel


# === Zutaten und Gerichte ===

class Zutat(BaseModel):
    """Eine einzelne Zutat mit Menge und Kategorie."""
    name: str
    menge: float
    einheit: str
    kategorie: str  # obst_gemuese, kuehlregal, trockenware, sonstiges


class Gericht(BaseModel):
    """Ein Gericht mit allen Details."""
    name: str
    dauer_minuten: int
    schwierigkeit: str  # einfach, mittel, aufwändig
    zutaten: list[Zutat]
    schritte: list[str]
    kleinkind_tipp: Optional[str] = None


class Tagesplan(BaseModel):
    """Ein Tag im Wochenplan."""
    tag: str  # Montag, Dienstag, ...
    gericht: Gericht


# === Einkaufsliste ===

class EinkaufsItem(BaseModel):
    """Ein Eintrag auf der Einkaufsliste."""
    name: str
    menge: float
    einheit: str


class Einkaufsliste(BaseModel):
    """Gruppierte Einkaufsliste."""
    obst_gemuese: list[EinkaufsItem] = []
    kuehlregal: list[EinkaufsItem] = []
    trockenware: list[EinkaufsItem] = []
    sonstiges: list[EinkaufsItem] = []


# === Wochenplan ===

class Wochenplan(BaseModel):
    """Kompletter Wochenplan mit Einkaufsliste."""
    wochenplan: list[Tagesplan]
    einkaufsliste: Einkaufsliste


# === Historie ===

class HistorieGericht(BaseModel):
    """Ein Gericht in der Wochenhistorie."""
    tag: str  # Mo, Di, Mi, Do, Fr, Sa, So
    name: str
    bewertung: Optional[str] = None  # gut, ok, schlecht


class HistorieWoche(BaseModel):
    """Eine Woche in der Historie."""
    kalenderwoche: str  # z.B. "2026-W08"
    gerichte: list[HistorieGericht]


class Historie(BaseModel):
    """Rollierende Wochenhistorie (letzte 3 Wochen)."""
    wochen: list[HistorieWoche] = []


# === Favorites ===

class FavoriteEintrag(BaseModel):
    """Ein Hit oder Miss."""
    name: str
    notiz: Optional[str] = None


class Favorites(BaseModel):
    """Hits und Misses."""
    hits: list[FavoriteEintrag] = []
    misses: list[FavoriteEintrag] = []


# === Profil ===

class Person(BaseModel):
    """Eine Person im Haushalt."""
    name: str
    alter: Optional[int] = None
    besonderheiten: Optional[str] = None


class Profil(BaseModel):
    """Familienprofil."""
    personen: list[Person] = []
    ernaehrung: str = "vegetarisch"
    allergien: list[str] = []
    unvertraeglichkeiten: list[str] = []
    abneigungen: list[str] = []
    vorlieben: list[str] = []
    kuechenausstattung: list[str] = []


# === API Request/Response ===

class RueckblickTag(BaseModel):
    """Rückblick für einen Tag der letzten Woche."""
    tag: str
    geplant: str
    gekocht: bool = True
    stattdessen: Optional[str] = None


class GeneratePlanRequest(BaseModel):
    """Request für Wochenplan-Generierung."""
    besonderheiten: str = ""
    rueckblick: list[RueckblickTag] = []


class GeneratePlanResponse(BaseModel):
    """Response nach Wochenplan-Generierung."""
    success: bool
    plan: Optional[Wochenplan] = None
    error: Optional[str] = None


class ConfirmPlanRequest(BaseModel):
    """Request für Plan-Bestätigung mit Rückblick."""
    rueckblick: list[RueckblickTag] = []


class LetzteWocheResponse(BaseModel):
    """Response mit den Gerichten der letzten Woche."""
    kalenderwoche: Optional[str] = None
    gerichte: list[RueckblickTag] = []
