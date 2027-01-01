"""Template modules (plan 121): the parts of a Saga template a Saga keeps on or off, and the packs it reads.

A template names its **modules** and tags what belongs to each; what has no tag is the template's core, always there.

    "modules": [{"key", "name", "description", "on": bool, "requires": [module keys],
                 "declaration": text or None (what whoever turns it on declares, e.g. owning the book),
                 "declared": bool}]

Tagged with `"module": key`: archetype categories, archetypes, actions, conditions, the creation's slots and the
guidance's themes. `active` gives the document as the Saga plays it: the entries of modules that are off taken out
(an archetype of a category taken out goes with it; a creation slot keeps the categories still there, and goes when
none is, as do the choices archetypes open; an action stops triggering the actions taken out). A module is on only with the modules it requires, and with its declaration made.

A template may also read **packs** (`"packs": [key]`, domain/packs.py): big shared lists of archetypes kept once for
the whole app instead of in every Saga's document. A pack's entries are tagged with modules too; the ones whose
module is on join the document's archetypes.

Pure: no database, no HTTP.
"""
from __future__ import annotations

import re
from typing import Any

MAX_MODULES = 40
_KEY = re.compile(r"^[a-z][a-z0-9_]{0,39}$")
# The lists of a document whose entries a module can own
TAGGED = ("archetype_categories", "archetypes", "actions", "conditions")


class ModuleError(ValueError):
    pass


def clean(raw: Any) -> list[dict]:
    """A template's modules, checked."""
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > MAX_MODULES:
        raise ModuleError(f"modules: a list of at most {MAX_MODULES}")
    out: list[dict] = []
    for item in raw:
        if not isinstance(item, dict):
            raise ModuleError("A module is an object")
        key, name = str(item.get("key") or ""), " ".join(str(item.get("name") or "").split())[:60]
        if not _KEY.match(key) or not name or any(m["key"] == key for m in out):
            raise ModuleError("A module needs a key (once) and a name")
        requires = item.get("requires") or []
        if not isinstance(requires, list) or any(not isinstance(r, str) for r in requires):
            raise ModuleError(f"{name}: requires is a list of module keys")
        declaration = " ".join(str(item.get("declaration") or "").split())[:300] or None
        out.append({"key": key, "name": name, "description": str(item.get("description") or "").strip()[:600],
                    "group": " ".join(str(item.get("group") or "").split())[:40],
                    "on": bool(item.get("on", False)), "requires": list(dict.fromkeys(requires)),
                    "declaration": declaration, "declared": bool(item.get("declared", False)) and declaration is not None})
    known = {m["key"] for m in out}
    for module in out:
        missing = [r for r in module["requires"] if r not in known or r == module["key"]]
        if missing:
            raise ModuleError(f"{module['name']} requires an unknown module '{missing[0]}'")
    by_key = {m["key"]: m for m in out}
    for module in out:
        if not module["on"]:
            continue
        if module["declaration"] and not module["declared"]:
            raise ModuleError(f"{module['name']}: its declaration isn't made")
        off = [by_key[r]["name"] for r in module["requires"] if not by_key[r]["on"]]
        if off:
            raise ModuleError(f"{module['name']} needs {off[0]} turned on")
    return out


def switch(raw: Any, key: str, on: bool, declared: bool | None = None) -> list[dict]:
    """The modules with one turned on or off. Turning one on needs its declaration made (`declared`); turning one
    off turns off the ones that require it."""
    modules = [dict(m) for m in (raw or []) if isinstance(m, dict)]
    found = next((m for m in modules if m.get("key") == key), None)
    if found is None:
        raise ModuleError(f"Unknown module '{key}'")
    if declared is not None:
        found["declared"] = bool(declared)
    found["on"] = bool(on)
    if on and found.get("declaration") and not found.get("declared"):
        raise ModuleError(f"{found.get('name')}: declare it first")
    if not on:
        gone, changed = {key}, True
        while changed:  # whatever requires one that's off goes off with it
            changed = False
            for module in modules:
                if module.get("on") and gone & set(module.get("requires") or []):
                    module["on"] = False
                    gone.add(module["key"])
                    changed = True
    return clean(modules)


def _open(archetype: Any, categories: set) -> Any:
    """An archetype whose slots choose only from categories that are there (a slot left with none goes)."""
    slots = archetype.get("slots") if isinstance(archetype, dict) else None
    if not isinstance(slots, list) or not slots:
        return archetype
    out, changed = [], False
    for slot in slots:
        source = slot.get("from") if isinstance(slot, dict) else None
        named = source.get("categories") if isinstance(source, dict) else None
        if isinstance(named, list) and any(c not in categories for c in named):
            changed = True
            left = [c for c in named if c in categories]
            if not left and not source.get("keys"):
                continue
            slot = {**slot, "from": {**source, "categories": left}}
        out.append(slot)
    return {**archetype, "slots": out} if changed else archetype


def _triggers(action: Any, there: set) -> Any:
    """An action triggering, and running after, only actions that are there."""
    after = action.get("after") if isinstance(action, dict) else None
    if isinstance(after, list) and any(k not in there for k in after):
        action = {**action, "after": [k for k in after if k in there]}
    triggers = action.get("triggers") if isinstance(action, dict) else None
    if not isinstance(triggers, list) or all(not isinstance(t, dict) or t.get("action") in there for t in triggers):
        return action
    return {**action, "triggers": [t for t in triggers if not isinstance(t, dict) or t.get("action") in there]}


def active(doc: dict, packs: dict[str, dict] | None = None) -> tuple[dict, list[dict], list[dict]]:
    """The document as it's played, its modules, and the packs it reads ({key, name, version, count}: how many of
    its entries are in). The document given is left as it is."""
    modules = clean(doc.get("modules"))
    read = doc.get("packs") or []
    if not isinstance(read, list) or any(not isinstance(p, str) for p in read):
        raise ModuleError("packs: a list of pack keys")
    if not modules and not read:
        return doc, modules, []
    known = {m["key"] for m in modules}
    on = {m["key"] for m in modules if m["on"]}

    def kept(entry: Any, label: str) -> bool:
        module = entry.get("module") if isinstance(entry, dict) else None
        if module is None:
            return True
        if module not in known:
            raise ModuleError(f"{label} {str(entry.get('name') or entry.get('key'))!r} is of an unknown module '{module}'")
        return module in on

    out = dict(doc)
    for key in TAGGED:
        if isinstance(doc.get(key), list):
            out[key] = [e for e in doc[key] if kept(e, key)]
    used: list[dict] = []
    for pack_key in dict.fromkeys(read):
        pack = (packs or {}).get(pack_key)
        if pack is None:
            raise ModuleError(f"Unknown pack '{pack_key}'")
        entries = [e for e in pack["entries"] if e.get("module") in on or (e.get("module") is None)]
        if entries:
            categories = list(out.get("archetype_categories") or [])
            for category in pack.get("categories") or []:
                if not any(isinstance(c, dict) and c.get("key") == category["key"] for c in categories):
                    categories.append(category)
            out["archetype_categories"] = categories
            out["archetypes"] = [*(out.get("archetypes") or []), *entries]
        used.append({"key": pack["key"], "name": pack["name"], "version": pack["version"], "count": len(entries)})
    categories = {c.get("key") for c in out.get("archetype_categories") or [] if isinstance(c, dict)}
    if isinstance(out.get("archetypes"), list):
        out["archetypes"] = [a for a in out["archetypes"] if not isinstance(a, dict) or a.get("category") in categories]
    if isinstance(out.get("archetypes"), list):  # the choices an archetype opens keep the categories still there
        out["archetypes"] = [_open(a, categories) for a in out["archetypes"]]
    if isinstance(out.get("actions"), list) and isinstance(doc.get("actions"), list) and len(out["actions"]) != len(doc["actions"]):
        there = {a.get("key") for a in out["actions"] if isinstance(a, dict)}
        out["actions"] = [_triggers(a, there) for a in out["actions"]]
    creation = doc.get("creation")
    if isinstance(creation, dict) and isinstance(creation.get("slots"), list):
        slots = []
        for slot in creation["slots"]:
            if not kept(slot, "creation slot"):
                continue
            source = slot.get("from") if isinstance(slot, dict) else None
            if isinstance(source, dict) and isinstance(source.get("categories"), list):
                left = [c for c in source["categories"] if c in categories]
                if not left and not source.get("keys"):
                    continue
                slot = {**slot, "from": {**source, "categories": left}}
            slots.append(slot)
        out["creation"] = {**creation, "slots": slots}
        level = creation.get("level")
        if isinstance(level, dict) and isinstance(level.get("slots"), list):
            there = {s.get("key") for s in slots if isinstance(s, dict)}
            out["creation"]["level"] = {**level, "slots": [s for s in level["slots"] if s in there]}
    guidance = doc.get("guidance")
    if isinstance(guidance, dict) and isinstance(guidance.get("themes"), list):
        out["guidance"] = {**guidance, "themes": [t for t in guidance["themes"] if kept(t, "theme")]}
    return out, modules, used
