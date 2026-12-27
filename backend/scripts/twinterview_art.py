"""The pictures of the DnD Twinterview Lite template (plan 110): the classes' and the vampire lineages' art, as the
template file's art part.

The pictures are the book's own art, read from the Chasheet app's content folder (`class-<name>.webp`,
`race-<name>.webp`), or from the folder named by the environment variable TWINTERVIEW_ART. Each goes into the file
whole, under the key of the archetype that shows it. Used by build_twinterview_template.py; never run by itself.
"""
from __future__ import annotations

import base64
import os
from pathlib import Path

DEFAULT_ART = Path(__file__).resolve().parents[3] / "Chasheet" / "backend" / "chasheet" / "content" / "twilight-interview" / "art"
# Which picture each category's archetypes take: the file's prefix, and the archetype key's prefix before the name
SOURCES = {"class": ("class-", ""), "lineage": ("race-", "lineage_")}
SMALL_OVER = 3 * 1024 * 1024  # of art in the file: past it, the smaller copies (`-sm`) go in


def folder() -> Path:
    return Path(os.environ.get("TWINTERVIEW_ART") or DEFAULT_ART)


def _files(archetypes: list[dict], art: Path, suffix: str) -> dict[str, Path]:
    found = {}
    for archetype in archetypes:
        source = SOURCES.get(archetype.get("category"))
        if source is None or not str(archetype.get("key", "")).startswith(source[1]):
            continue
        name = archetype["key"][len(source[1]):].replace("_", "-")
        path = art / f"{source[0]}{name}{suffix}.webp"
        if path.is_file():
            found[archetype["key"]] = path
    return found


def art_for(archetypes: list[dict], art: Path | None = None) -> tuple[dict, dict[str, str]]:
    """The art part ({"pictures": {key: {"type", "data"}}}) and which picture each archetype shows ({archetype key:
    art key}), for the archetypes that have a picture in the folder."""
    art = art or folder()
    if not art.is_dir():
        raise SystemExit(f"The template's pictures aren't at {art}: set TWINTERVIEW_ART to their folder")
    files = _files(archetypes, art, "")
    if sum(path.stat().st_size for path in files.values()) * 4 // 3 > SMALL_OVER:
        files = _files(archetypes, art, "-sm")
    pictures = {key: {"type": "image/webp", "data": base64.b64encode(path.read_bytes()).decode("ascii")} for key, path in files.items()}
    return {"pictures": pictures}, {key: key for key in files}


def apply(doc: dict) -> int:
    """Puts the art part in a template document and each picture on its archetype; returns how many pictures."""
    part, shown = art_for(doc["archetypes"])
    for archetype in doc["archetypes"]:
        if archetype["key"] in shown:
            archetype["picture"] = {"art": shown[archetype["key"]]}
    if part["pictures"]:
        doc["art"] = part
    return len(part["pictures"])
