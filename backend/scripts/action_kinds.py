"""What each of a generated template's actions is like (plan 139: an action's `kind`): how a Stage shows it being run.
Used by the template generators; never run by itself."""


def kind_of(action: dict) -> str:
    """Spell-like: a way to cast. System: what has no button (bookkeeping the rests and the turns run). Common: the
    rests and what everyone does. Ability-like: the rest of what an archetype brings."""
    if action.get("kind"):
        return action["kind"]
    key, name = action["key"], action["name"].lower()
    if action.get("uses") or key.startswith("cast_"):
        return "spell"
    if action.get("listed") is False or key.startswith("restore_"):
        return "system"
    if "rest" in name.replace(":", " ").split() or key.startswith("spend_hit_die") or not action.get("archetypes"):
        return "common"
    return "ability"


def mark(actions: list[dict]) -> None:
    for action in actions:
        kind = kind_of(action)
        if kind != "common":  # (the kind of an action that says none)
            action["kind"] = kind
