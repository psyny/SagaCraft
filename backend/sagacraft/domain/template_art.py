"""Pictures in a Saga template (plan 110): which of a template's things carry one, and a template file's art part.

An archetype and a guidance theme may each have a `picture`. In a **Saga's** template it names one of the Saga's
uploads: `{"file_id": 12}`. In a template **file** it names a picture of the file's art part by its key:

    "archetypes": [{"key": "werewolf", ..., "picture": {"art": "werewolf"}}]
    "parts": {"art": {"pictures": {"werewolf": {"type": "image/webp", "data": "<the file, base64>"}}}}

so a file can be written by hand: put the picture's bytes (base64) under a key of your choosing, and that key on what
shows it. A picture may be named by several things. Exporting embeds the Saga's pictures this way; importing makes
each one named by what comes in an upload of the Saga (services/template_art.py). Pure: no database here.
"""
from __future__ import annotations

import re
from typing import Any, Iterator

MAX_PICTURES = 300
MAX_BYTES = 40 * 1024 * 1024  # of pictures in one file, decoded
_KEY = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$")


def holders(doc: Any) -> Iterator[tuple[str, dict]]:
    """What may carry a picture in a flat template document: ("archetype" | "theme", the thing)."""
    if not isinstance(doc, dict):
        return
    archetypes = doc.get("archetypes")
    for item in archetypes if isinstance(archetypes, list) else []:
        if isinstance(item, dict):
            yield "archetype", item
    guidance = doc.get("guidance")
    themes = guidance.get("themes") if isinstance(guidance, dict) else None
    for item in themes if isinstance(themes, list) else []:
        if isinstance(item, dict):
            yield "theme", item


def file_id(picture: Any) -> int | None:
    """The upload a picture names ({"file_id"}), if it does."""
    value = picture.get("file_id") if isinstance(picture, dict) else None
    return value if isinstance(value, int) and not isinstance(value, bool) else None


def art_key(picture: Any) -> str | None:
    """The art part's picture a picture names ({"art": key}), if it does."""
    value = picture.get("art") if isinstance(picture, dict) else None
    return value if isinstance(value, str) and _KEY.match(value) else None


def file_ids(doc: Any) -> list[int]:
    """The uploads a document's pictures name, each once, in order."""
    found = [file_id(item.get("picture")) for _, item in holders(doc)]
    return list(dict.fromkeys(i for i in found if i is not None))


def art_keys(doc: Any) -> list[str]:
    """The art pictures a document names, each once, in order."""
    found = [art_key(item.get("picture")) for _, item in holders(doc)]
    return list(dict.fromkeys(k for k in found if k is not None))


def pictures_of(art: Any) -> dict:
    pictures = art.get("pictures") if isinstance(art, dict) else None
    return pictures if isinstance(pictures, dict) else {}


def decoded_size(entry: Any) -> int:
    """About how many bytes an art picture is once decoded (from its base64 text's length)."""
    data = entry.get("data") if isinstance(entry, dict) else None
    return len(data) * 3 // 4 if isinstance(data, str) else 0


def problem(art: Any) -> str | None:
    """Why an art part can't be read at all (None: it can). One broken picture isn't a reason: the import skips it."""
    if not isinstance(art, dict) or not isinstance(art.get("pictures", {}), dict):
        return 'A template file\'s art part is {"pictures": {key: {"type", "data"}}}'
    pictures = pictures_of(art)
    if len(pictures) > MAX_PICTURES:
        return f"A template file carries at most {MAX_PICTURES} pictures (this one has {len(pictures)})"
    if any(not isinstance(key, str) or not _KEY.match(key) for key in pictures):
        return "A picture's key in the art part: letters, numbers, '_', '-' and '.', at most 80"
    total = sum(decoded_size(entry) for entry in pictures.values())
    if total > MAX_BYTES:
        return f"A template file carries at most {MAX_BYTES // (1024 * 1024)} MB of pictures (this one has {total // (1024 * 1024)} MB)"
    return None


def summary(art: Any) -> dict[str, int]:
    """An art part in numbers: how many pictures, and their size in bytes."""
    pictures = pictures_of(art)
    return {"pictures": len(pictures), "bytes": sum(decoded_size(entry) for entry in pictures.values())}


def strip(doc: Any, files: bool = False, art: bool = True) -> Any:
    """The document without its pictures that name an art picture (`art`) or an upload (`files`), in place. A picture
    that names neither goes too."""
    for _, item in holders(doc):
        if "picture" not in item:
            continue
        picture = item["picture"]
        if (file_id(picture) is None or files) and (art_key(picture) is None or art):
            del item["picture"]
    return doc


def take(doc: dict, theirs: Any) -> dict:
    """A Saga's document takes a file's pictures for what it has of the same key and no picture of its own (`theirs`:
    the file, flat), in place."""
    offered: dict[tuple[str, str], dict] = {}
    for kind, item in holders(theirs):
        key = art_key(item.get("picture"))
        if key is not None and isinstance(item.get("key"), str):
            offered[(kind, item["key"])] = {"art": key}
    for kind, item in holders(doc):
        if item.get("picture") is None and (kind, item.get("key")) in offered:
            item["picture"] = dict(offered[(kind, item["key"])])
    return doc
