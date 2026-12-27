"""Guidance for building characters (plan 109): data in the Saga template, made and changed by hand like the rest.

A **theme** is a kind of character a player may want to be ("Pack Alpha"): a pitch, the tags it likes (each with a
weight), a **plan** (the archetypes it takes, in the order it takes them, each with a note: a ready-made build), the
scores it suggests and how hard it is to play. Archetypes carry tags (their rules: domain/build.py); one *fits* a
theme by the tags they share. `tags` gives tags their words (a name, a line of text) where they're shown.

    {"tags": [{"key", "name", "text"}],
     "themes": [{"key", "name", "pitch", "text", "difficulty": 1..3, "tags": {tag: 1..3},
                 "plan": [{"key": archetype, "level": n, "note"}], "scores": {variable: value}, "picture"}]}

The server only keeps and checks it; the builder (frontend saga/build/guidance.ts) reads it: nothing here decides
what a character may take."""
import re
from typing import Any

from domain.build import BuildError, _TAG, _int, _list, _number, _slug

MAX_THEMES, MAX_PLAN, MAX_WORDS = 80, 120, 200


def _picture(raw: Any) -> dict | None:
    """A picture of the Saga's: {"file_id"} (who it shows to is the template's readers)."""
    if isinstance(raw, dict) and isinstance(raw.get("file_id"), int) and not isinstance(raw.get("file_id"), bool):
        return {"file_id": raw["file_id"]}
    return None


def _tag(value: Any, label: str) -> str:
    text = re.sub(r"\s+", " ", str(value or "")).strip().lower()[:30]
    if not _TAG.match(text):
        raise BuildError(f"{label}: tags are short words (letters, numbers, spaces)")
    return text


def clean(raw: Any, archetypes: dict, score_variables: list[str]) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    tags = []
    for item in _list(raw.get("tags"), MAX_WORDS, "Guidance: tags"):
        if not isinstance(item, dict):
            raise BuildError("Guidance: a tag is an object")
        key = _tag(item.get("key"), "Guidance")
        if any(t["key"] == key for t in tags):
            continue
        tags.append({"key": key, "name": str(item.get("name") or "").strip()[:40] or key.capitalize(),
                     "text": str(item.get("text") or "").strip()[:200]})
    themes = []
    taken: set[str] = set()
    for item in _list(raw.get("themes"), MAX_THEMES, "Guidance: themes"):
        if not isinstance(item, dict) or not str(item.get("name") or "").strip():
            raise BuildError("Guidance: a theme needs a name")
        name = str(item["name"]).strip()[:60]
        key = str(item.get("key") or "")
        if not key or key in taken:
            key = _slug(name, taken, "theme")
        taken.add(key)
        likes = {}
        for tag, weight in list((item.get("tags") if isinstance(item.get("tags"), dict) else {}).items())[:12]:
            likes[_tag(tag, f"{name}")] = _int(weight, 1, 3, f"{name}: a tag's weight", 1)
        plan = []
        for step in _list(item.get("plan"), MAX_PLAN, f"{name}: its plan"):
            if not isinstance(step, dict) or step.get("key") not in archetypes:
                raise BuildError(f"{name}: its plan names archetypes of the template")
            found = archetypes[step["key"]]
            plan.append({"key": found.key, "level": _int(step.get("level"), 1, found.max_level, f"{name}: {found.name}'s level", 1),
                         "note": str(step.get("note") or "").strip()[:400]})
        given = item.get("scores") if isinstance(item.get("scores"), dict) else {}
        scores = {k: _number(v, f"{name}: a score", -100, 1000) for k, v in given.items() if k in score_variables and v is not None}
        theme = {"key": key, "name": name, "pitch": str(item.get("pitch") or "").strip()[:200],
                 "text": str(item.get("text") or "").strip()[:1200],
                 "difficulty": _int(item.get("difficulty"), 1, 3, f"{name}: how hard it is", 1),
                 "tags": likes, "plan": plan, "scores": scores}
        picture = _picture(item.get("picture"))
        if picture:
            theme["picture"] = picture
        themes.append(theme)
    return {"tags": tags, "themes": themes}


def take_plan(creation: dict, build: dict, theme: dict, evaluate: Any, allowed: int | None) -> dict:
    """A build with everything of a theme's plan the rules allow now ("Fill in from its plan"): in every open choice,
    the plan's steps that can be taken (an option that isn't blocked, with picks or points left; a choice of one only
    while it's empty). What was chosen stays. Levels in the choices that make the character's level stop at
    `allowed` (None: they stay as they are, a new one at 1). One pick at a time, a level at a time, each kept only
    if the build has no more wrong with it than before (a pick opens other choices, and the next level of something
    may need more than the one before); `evaluate(build)` is domain/build.evaluate for this character. Its scores
    become the theme's when it has none and the template has a way to place them."""
    import copy

    build = copy.deepcopy(build)
    build.setdefault("picks", {})
    rules = creation.get("scores")
    if theme.get("scores") and not build.get("scores") and rules:
        method = next((m for kinds in (("array", "points"), ("manual",)) for m in rules["methods"] if m["kind"] in kinds), None)
        if method:
            build["scores"] = {"method": method["key"], "values": dict(theme["scores"])}
    level_paths = {f"*:{slot}" for slot in (creation.get("level") or {}).get("slots") or []}

    def wrong(result: Any) -> int:
        return sum(1 for i in result.issues if i["level"] == "error")

    def candidate(result: Any, refused: set) -> tuple | None:
        """The plan's next pick the choices have room for: (path, key, level)."""
        picks = build["picks"]
        total = sum(p.get("level", 1) for path in level_paths for p in picks.get(path) or [])
        have = {a["key"]: a["level"] for a in result.archetypes}  # (however it has them: picked elsewhere, given)
        for step in theme.get("plan") or []:
            for slot in result.slots:
                option = next((o for o in slot["options"] if o["key"] == step["key"]), None)
                if option is None:
                    continue
                path = slot["path"]
                mine_list = picks.get(path) or []
                mine = next((p["level"] for p in mine_list if p["key"] == step["key"]), 0)
                had = have.get(step["key"], 0)
                # (what it has from elsewhere counts; only a choice that stacks adds to it)
                if option["blocked"] or had >= step["level"] or (not mine and had and not slot.get("stack")):
                    continue
                target = mine + 1
                if path in level_paths:
                    target = max(mine, 1) if allowed is None else min(step["level"], option["max"], mine + max(0, allowed - total))
                if target <= mine or target > option["max"] or (path, step["key"], target) in refused:
                    continue
                left = slot["budget"] - slot["spent"]
                if slot["mode"] == "count" and slot["budget"] == 1:
                    if any(p["key"] != step["key"] for p in mine_list):
                        continue
                elif slot["mode"] == "points":
                    if (target - mine) * (option["cost"] or 0) > left:
                        continue
                elif not mine and left < 1:
                    continue
                return path, step["key"], target
        return None

    result = evaluate(build)
    refused: set = set()
    for _turn in range(400):
        found = candidate(result, refused)
        if found is None:
            break
        path, key, level = found
        trial = copy.deepcopy(build)
        mine_list = trial["picks"].get(path) or []
        trial["picks"][path] = ([{**p, "level": level} if p["key"] == key else p for p in mine_list]
                                if any(p["key"] == key for p in mine_list) else [*mine_list, {"key": key, "level": level}])
        worked = evaluate(trial)
        if wrong(worked) > wrong(result):
            refused.add(found)
            continue
        build, result = trial, worked
    return build
