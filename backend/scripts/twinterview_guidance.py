"""DnD Twinterview Lite's guidance (plan 109): themes ("I want to be a..."), each with the tags it likes, a plan
(a ready-made build, level by level) and suggested scores; and the tags of every archetype.

The source is the owner's own data in `twinterview_guidance_data/` (themes.yaml, tags.yaml, templates/*.yaml: one
ready-made build per theme, written with the book's ids). `apply` turns it into the template's `guidance` section
and adds each archetype's tags; what the template has no archetype for (general feats, a background the book
dropped) is left out and counted. Change the guidance in those files, never in the JSON.
"""
from __future__ import annotations

import re
from pathlib import Path

import yaml

DATA = Path(__file__).resolve().parent / "twinterview_guidance_data"
ABILITIES = {"STR": "strength", "DEX": "dexterity", "CON": "constitution", "INT": "intelligence", "WIS": "wisdom", "CHA": "charisma"}


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(text).lower().replace("'", "")).strip("_")


def _tag(tag: str) -> str:
    return slug(tag).replace("_", " ")


class Plan:
    """A theme's plan as it's gathered: one step per archetype, its level raised each time it's taken again."""

    def __init__(self, known: dict[str, dict]) -> None:
        self.known = known
        self.steps: list[dict] = []
        self.skipped: list[str] = []

    def take(self, key: str | None, note: str = "", levels: int = 1, what: str = "") -> bool:
        if key not in self.known:
            self.skipped.append(what or str(key))
            return False
        top = self.known[key].get("max_level") or 1
        step = next((s for s in self.steps if s["key"] == key), None)
        if step is None:
            self.steps.append({"key": key, "level": min(levels, top), "note": note})
        else:
            step["level"] = min(step["level"] + levels, top)
        return True


def apply(t, doc: dict) -> tuple[dict, list[str]]:
    """The template's guidance, with archetypes' tags added in place. Returns it and what was left out."""
    known = {a["key"]: a for a in t.archetypes}
    tags = yaml.safe_load((DATA / "tags.yaml").read_text(encoding="utf-8"))
    themes = yaml.safe_load((DATA / "themes.yaml").read_text(encoding="utf-8"))["themes"]
    builds = {b["theme"]: b for b in (yaml.safe_load(f.read_text(encoding="utf-8")) for f in sorted((DATA / "templates").glob("*.yaml")))}
    left_out: list[str] = []

    def key_of(class_key: str, book_id: str) -> str | None:
        """An id of the guidance files as an archetype's key (a rank of a discipline or dominion: that archetype)."""
        book_id = book_id.split(":", 1)[1] if book_id.startswith(("rank:", "node:")) else book_id
        return t.ids.get((class_key, book_id))

    def tag(key: str | None, names: list[str]) -> None:
        if key in known:
            mine = known[key].setdefault("tags", [])
            mine += [_tag(n) for n in names if _tag(n) not in mine]
            del mine[12:]

    for class_key, items in tags["items"].items():
        for book_id, names in items.items():
            key = key_of(class_key, book_id)
            if key is None:
                left_out.append(f"tags: {class_key} {book_id}")
            tag(key, names)
    for race, names in tags["races"].items():
        tag(f"lineage_{slug(race)}", names)
    for background, names in tags["backgrounds"].items():
        tag(f"background_{slug(background)}", names)

    skills = {a["name"]: a["key"] for a in t.archetypes if a["category"] == "skill"}
    out = []
    for theme in themes:
        class_key = theme["class"]
        plan = Plan(known)
        build = builds.get(theme["id"])
        top = max(build["levels"]) if build else 1
        plan.take(class_key, levels=top)
        scores: dict = {}
        if build:
            plan.take(f"lineage_{slug(build['race'])}", what=f"lineage {build['race']}")
            # (its build's background, else the first of the theme's the book still has)
            backgrounds = [f"background_{slug(b)}" for b in [build["background"], *(theme.get("backgrounds") or [])]]
            plan.take(next((b for b in backgrounds if b in known), None), what=f"background {build['background']}")
            for name in (build.get("skills") or {}).get("class") or []:
                plan.take(skills.get(name), what=f"skill {name}")
            scores = {ABILITIES[a]: v for a, v in ((build.get("abilities") or {}).get("base") or {}).items()}
            for ability, amount in ((build.get("abilities") or {}).get("increase") or {}).items():
                plan.take(f"increase_{ABILITIES[ability]}", levels=amount)
            for level in sorted(build["levels"]):
                step = build["levels"][level] or {}
                note = f"Level {level}. {(build.get('guide') or {}).get(level, '')}".strip()
                taken = False
                for book_id in (step.get("free") or {}).values():
                    taken = plan.take(key_of(class_key, book_id), "" if taken else note, what=book_id) or taken
                if step.get("node"):
                    taken = plan.take(key_of(class_key, step["node"]), "" if taken else note, what=f"node {step['node']}") or taken
                for book_id in step.get("picks") or []:
                    taken = plan.take(key_of(class_key, book_id), "" if taken else note, what=book_id) or taken
                feat = step.get("feat") or {}
                if feat.get("id") == "ability-score-improvement":
                    for ability, amount in (feat.get("abilities") or {}).items():
                        plan.take(f"increase_{ABILITIES[ability]}", levels=amount)
                elif feat:
                    plan.skipped.append(f"feat {feat.get('id')}")
                for name in step.get("expertise") or []:
                    plan.take(skills.get(name), what=f"expertise {name}")
        else:
            left_out.append(f"{theme['id']}: no ready-made build")
        left_out += [f"{theme['id']}: {what}" for what in plan.skipped]
        out.append({"key": slug(theme["id"]), "name": theme["name"], "pitch": theme["pitch"], "text": theme["text"],
                    "difficulty": theme.get("difficulty", 1), "tags": {_tag(k): v for k, v in theme["tags"].items()},
                    "plan": plan.steps, "scores": scores})
    words = [{"key": _tag(v["id"]), "name": v["label"], "text": v["text"]} for v in tags["vocabulary"]]
    return {"tags": words, "themes": out}, left_out
