"""A Saga's own Saga template (the Template page): its variables and types, its starting content, export and
import. Rules in domain/saga_template.py; parsing in domain/ruleset.py. Every Saga has its own copy, made when the
Saga is (plan 41: before, a Saga read its built-in file until its first edit). What a file carries besides
(display templates, fog presets, EFX environments, Stages, groups): services/template_extras.py. See
docs/concepts/rulesets.md ("Saga templates").
"""
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from domain import display, fog
from domain import saga_template as tpl
from domain import template_art
from domain import template_parts as parts_rules
from domain.clone import clone
from domain.ruleset import available_rulesets, get_ruleset
from models import CharacterGroup, DisplayTemplate, Environment, FogPreset, Resource, Saga, SagaMember, Stage
from services.access import get_saga, require_admin
from services.errors import BadRequest
from services import template_art as art_svc
from services.resources import ruleset_for


def builtin(key: str) -> dict:
    """A built-in template file's document (flat: every part)."""
    return clone(get_ruleset(key).data)


def builtins() -> list[dict]:
    return [{"key": r.key, "name": r.name, "version": r.version, "description": r.data.get("description", "")}
            for r in available_rulesets()]


def builtin_list(member: SagaMember) -> list[dict]:
    """Plan 104: the built-in templates a Saga's DM can import from."""
    require_admin(member)
    return builtins()


def source_of(body: dict) -> Any:
    """What an import reads (plan 104): the file sent, or the built-in template named (`builtin`)."""
    if body.get("builtin") is not None:
        key = body["builtin"]
        if not isinstance(key, str) or key not in {r.key for r in available_rulesets()}:
            raise BadRequest("Unknown built-in template")
        return builtin(key)
    return body.get("file")


def with_app_kinds(doc: dict, ruleset_key: str) -> dict:
    """Kinds and variables the app added after a template was copied or written (events, then their end date):
    taken from the built-in template, so older copies and files get them without a migration."""
    kinds = doc.get("kinds") or {}
    # (read, never changed: no copy of the whole built-in template for its event kind)
    source = get_ruleset(ruleset_key if ruleset_key in {r.key for r in available_rulesets()} else "dnd_lite").data
    builtin_event = (source.get("kinds") or {}).get("event") or get_ruleset("dnd_lite").data["kinds"]["event"]
    if "event" not in kinds:
        return {**doc, "kinds": {**kinds, "event": clone(builtin_event)}}
    event = kinds["event"]
    shared = event.get("attributes") or []
    own = [a for t in (event.get("types") or {}).values() for a in (t.get("attributes") or [])]
    if any(a.get("ends") for a in shared + own):
        return doc
    end = next((a for a in builtin_event.get("attributes") or [] if a.get("ends")), None)
    if end is None or any(a.get("key") == end["key"] for a in shared + own):
        return doc
    # Right after the date
    at = next((i + 1 for i, a in enumerate(shared) if a.get("type") == "date" and a.get("required")), len(shared))
    attributes = [*shared[:at], clone(end), *shared[at:]]
    return {**doc, "kinds": {**kinds, "event": {**event, "attributes": attributes}}}


def document(saga: Saga) -> dict:
    doc = with_app_kinds(clone(saga.template), saga.ruleset_key) if saga.template is not None else tpl.definitions(builtin(saga.ruleset_key))
    if isinstance(doc.get("actions"), list):  # written before plan 37: gains are changes (saved so on its next change)
        from domain.actions import upgrade

        doc["actions"] = [upgrade(a) for a in doc["actions"]]
    return doc


def _usage(db: Session, saga_id: int) -> dict[str, dict[str, int]]:
    rows = db.execute(select(Resource.kind, Resource.type, func.count()).where(Resource.saga_id == saga_id)
                      .group_by(Resource.kind, Resource.type)).all()
    result: dict[str, dict[str, int]] = {}
    for kind, type_key, count in rows:
        result.setdefault(kind, {})[type_key] = count
    return result


def _archetype_counts(db: Session, saga_id: int) -> dict[str, int]:
    """How many characters have each archetype."""
    counts: dict[str, int] = {}
    for c in db.scalars(select(Resource).where(Resource.saga_id == saga_id, Resource.kind == "character",
                                               Resource.archetypes.is_not(None))).all():
        for picked in c.archetypes or []:
            key = (picked or {}).get("key")
            counts[key] = counts.get(key, 0) + 1
    return counts


def _archetype_usage(db: Session, saga_id: int, key: str) -> int:
    return _archetype_counts(db, saga_id).get(key, 0)


def _new_map_looks(defaults: dict) -> dict:
    """What a new map starts with (plan 94): its grid's looks and its tactical look."""
    from domain import maps

    full = maps.default_map(defaults)
    return {"grid": {k: full["grid"][k] for k in (*maps.GRID_LOOK_KEYS, "top", "terrain")}, "tactical": full["tactical"]}


def get(db: Session, member: SagaMember) -> dict:
    require_admin(member)
    saga = get_saga(db, member.saga_id)
    doc = document(saga)
    return _view(db, saga, doc, tpl.check(doc))


def _view(db: Session, saga: Saga, doc: dict, ruleset) -> dict:
    """The Template page's view of a document and its ruleset (read once, parsed once: a change's answer is made from
    what it just saved)."""
    return {
        "template": {**doc, "modules": ruleset.modules} if ruleset.modules else doc,  # plan 121: its modules, whole
        "movement": ruleset.movement,  # plan 62: the movement rules as they apply (defaults filled)
        # Plan 94: new maps' grid looks and tactical look, as a new map gets them (the app's where the template is silent)
        "maps": _new_map_looks(ruleset.map_defaults),
        "own_copy": saga.template is not None,
        "usage": _usage(db, saga.id),
        "archetype_usage": _archetype_counts(db, saga.id),
        "kinds": list(tpl.EDITABLE_KINDS),
        "new_types": list(tpl.NEW_TYPES),
        "display_templates": db.scalar(select(func.count()).select_from(DisplayTemplate)
                                       .where(DisplayTemplate.saga_id == saga.id)) or 0,
        "fog_presets": db.scalar(select(func.count()).select_from(FogPreset).where(FogPreset.saga_id == saga.id)) or 0,
        # What else goes with an export (plan 41)
        "environments": db.scalar(select(func.count()).select_from(Environment).where(Environment.saga_id == saga.id)) or 0,
        "stages": db.scalar(select(func.count()).select_from(Stage).where(Stage.saga_id == saga.id)) or 0,
        "groups": db.scalar(select(func.count()).select_from(CharacterGroup).where(CharacterGroup.saga_id == saga.id)) or 0,
        # Plan 110: its archetypes' and themes' pictures (the art part of an export): how many, their size
        "pictures": art_svc.numbers(db, saga.id, saga.template if isinstance(saga.template, dict) else {}),
    }


def _tagged(checked: list, raw: Any) -> list:
    """Checked entries with the module each belongs to (the document's tag, by key)."""
    tags = {i.get("key"): i["module"] for i in raw or [] if isinstance(i, dict) and i.get("module")}
    return [{**i, "module": tags[i.get("key")]} if i.get("key") in tags else i for i in checked]


def _save(db: Session, saga: Saga, doc: dict):
    """Checks and keeps the document; returns its ruleset (the template as played). What is kept is the **whole**
    document as checked (plan 121): the entries of modules that are off stay, and every entry keeps its module."""
    ruleset = tpl.check(doc)
    whole = ruleset
    if doc.get("modules"):  # read with every module on: what the played ruleset leaves out is checked and kept too
        whole = tpl.check({**doc, "modules": [{**m, "on": True, "declared": True} for m in doc["modules"] if isinstance(m, dict)]})
    if doc.get("actions") is not None:
        doc["actions"] = _tagged(whole.actions, doc["actions"])  # kept as checked (keys, defaults)
    if doc.get("conditions") is not None:
        doc["conditions"] = _tagged(whole.conditions, doc["conditions"])  # plan 76: the same
    if doc.get("creation") is not None:  # plan 100: the same
        doc["creation"] = {**whole.creation, "slots": _tagged(whole.creation.get("slots") or [], (doc["creation"] or {}).get("slots"))}
    if doc.get("guidance") is not None:  # plan 109: the same
        doc["guidance"] = {**whole.guidance, "themes": _tagged(whole.guidance.get("themes") or [], (doc["guidance"] or {}).get("themes"))}
    character = (doc.get("kinds") or {}).get("character") or {}
    if "lists" in character or "categories" in character:  # plan 112: the same
        character["lists"], character["categories"] = ruleset.variable_lists, ruleset.variable_categories
    if doc.get("archetypes"):  # ... and archetypes' building rules (choices' keys, defaults)
        for item in doc["archetypes"]:
            found = whole.archetypes.get(item.get("key"))
            if found is not None:
                item.pop("picture", None)  # kept only when it has one (plan 110)
                item.update(found.rules())
    art_svc.refuse_foreign(db, saga.id, doc)  # plan 110: archetypes' and themes' pictures are this Saga's uploads
    saga.template = doc
    saga.template_version = (saga.template_version or 1) + 1
    return ruleset


def command(db: Session, member: SagaMember, name: str, args: dict) -> dict:
    """One change to the Saga's template (the Template page's commands)."""
    require_admin(member)
    saga = get_saga(db, member.saga_id)
    doc = document(saga)
    args = args or {}
    kind, type_key = args.get("kind"), args.get("type")
    try:
        if name == "variable.add":
            doc = tpl.add_variable(doc, kind, type_key, args.get("variable") or {})
        elif name == "variable.update":
            doc = tpl.update_variable(doc, kind, type_key, str(args.get("key")), args.get("changes") or {})
        elif name == "variable.delete":
            doc = tpl.delete_variable(doc, kind, type_key, str(args.get("key")))
        elif name == "variable.move":
            doc = tpl.move_variable(doc, kind, type_key, str(args.get("key")), int(args.get("delta") or 0))
        elif name == "override.set":
            doc = tpl.set_override(doc, kind, str(type_key), str(args.get("key")), args.get("view"))
        elif name == "type.add":
            doc = tpl.add_type(doc, kind, str(args.get("name") or ""))
        elif name == "type.update":
            doc = tpl.update_type(doc, kind, str(type_key), args.get("changes") or {})
        elif name == "type.delete":
            used = _usage(db, saga.id).get(kind, {}).get(type_key, 0)
            doc = tpl.delete_type(doc, kind, str(type_key), used)
        elif name == "action.add":
            doc = tpl.add_action(doc, args.get("name"), args.get("on"))
        elif name == "action.update":
            doc = tpl.update_action(doc, str(args.get("key")), args.get("changes") or {})
        elif name == "action.delete":
            doc = tpl.delete_action(doc, str(args.get("key")))
        elif name == "archetype_category.add":
            doc = tpl.add_category(doc, args.get("name"))
        elif name == "archetype_category.update":
            doc = tpl.update_category(doc, str(args.get("key")), args.get("changes") or {})
        elif name == "archetype_category.delete":
            doc = tpl.delete_category(doc, str(args.get("key")))
        elif name == "archetype.add":
            doc = tpl.add_archetype(doc, args.get("name"), args.get("category"))
        elif name == "archetype.update":
            doc = tpl.update_archetype(doc, str(args.get("key")), args.get("changes") or {})
        elif name == "archetype.delete":
            doc = tpl.delete_archetype(doc, str(args.get("key")), _archetype_usage(db, saga.id, str(args.get("key"))))
        elif name == "module.set":  # plan 121: a module turned on or off (its declaration made)
            doc = tpl.set_module(doc, str(args.get("key")), bool(args.get("on")), args.get("declared"))
        elif name == "creation.set":  # plan 100: the choices every character makes, score methods
            doc = tpl.set_creation(doc, args.get("changes"))
        elif name == "categories.set":  # plan 112: lists of members, variable categories
            doc = tpl.set_categories(doc, args.get("changes"))
        elif name == "guidance.set":  # plan 109: themes, their plans, tags' words
            doc = tpl.set_guidance(doc, args.get("changes"))
        elif name == "starting.set":
            doc = tpl.set_starting(doc, args.get("changes") or {})
        elif name == "info.set":
            doc = tpl.set_info(doc, args.get("changes") or {})
        elif name == "condition.add":  # plan 76: the template's conditions
            doc = tpl.add_condition(doc, args.get("name"))
        elif name == "condition.update":
            doc = tpl.update_condition(doc, str(args.get("key")), args.get("changes") or {})
        elif name == "condition.delete":
            doc = tpl.delete_condition(doc, str(args.get("key")))
        elif name == "maps.set":  # plan 94: new maps' grid looks and tactical look
            doc = tpl.set_map_defaults(doc, args.get("changes"))
        elif name == "movement.set":  # plan 62: world or local maps' movement rules
            doc = tpl.set_movement(doc, args.get("map"), args.get("rules"))
        else:
            raise BadRequest(f"Unknown template command '{name}'")
        ruleset = _save(db, saga, doc)
    except tpl.TemplateError as exc:
        raise BadRequest(str(exc)) from None
    db.commit()
    from services.resources import keep_ruleset

    keep_ruleset(saga, doc, ruleset)  # (what everything reads next: not parsed a second time)
    return _view(db, saga, with_app_kinds(doc, saga.ruleset_key), ruleset)


# -- export and import --------------------------------------------------------


def export(db: Session, member: SagaMember, parts: list[str] | None = None) -> dict:
    """The Saga's template as a file: its definitions (character types with their player and instanceable flags),
    plus what the Saga made its own (display templates and which types they're the default for, fog presets; plan 41:
    EFX environments, Stages with their Sets' settings, character groups as the starting groups), so a Saga made
    from the file starts the same, without the Saga's content. Plan 99: in its parts (rules, game, display,
    starting); `parts`: only those. Plan 110: the art part carries the pictures of the rules' archetypes and themes;
    without it they go without pictures."""
    require_admin(member)
    if parts is not None and (not parts or set(parts) - set(parts_rules.PARTS)):
        raise BadRequest(f"Parts: some of {list(parts_rules.PARTS)}")
    if parts is not None and "art" in parts and "rules" not in parts:
        raise BadRequest("Pictures go with the rules: its archetypes and themes show them")
    from services.fog_presets import _all as all_presets

    saga = get_saga(db, member.saga_id)
    doc = tpl.definitions(document(saga))
    if parts is None or "art" in parts:
        art_svc.embed(db, saga, doc)
    else:
        template_art.strip(doc, files=True)
    doc["format"], doc["format_version"] = tpl.FORMAT, tpl.FORMAT_VERSION
    starting = doc.setdefault("starting", {})
    defaults = saga.display_defaults or {}
    templates = db.scalars(select(DisplayTemplate).where(DisplayTemplate.saga_id == saga.id).order_by(DisplayTemplate.id)).all()
    doc["display_templates"] = [{
        "name": t.name, "kind": t.kind, "config": display.upgrade(t.config),
        "for_types": sorted(k for k, v in (defaults.get(t.kind) or {}).items() if v == t.id),
    } for t in templates]
    doc["fog_presets"] = [{"name": p.name, "look": fog.normalize(p.look)} for p in all_presets(db, saga.id)]
    from services.calendars import calendar_of

    starting["calendar"] = calendar_of(db, saga)  # a Saga made from the file counts days the same way
    from services.template_extras import export_extras

    extras = export_extras(db, saga)
    starting["groups"] = extras.pop("groups")  # the Saga's groups, without their characters
    doc.update(extras)
    return parts_rules.only(parts_rules.split(doc), parts)


def parse_file(raw: Any) -> dict:
    """A template file, checked (for a new Saga or an import). A file from before plan 40 has character categories:
    they become types (and its display templates' categories, those types). Plan 99: a file in parts is read as
    the flat document; one without its rules part makes no Saga."""
    try:
        raw = parts_rules.flat(raw)
    except parts_rules.PartsError as exc:
        raise BadRequest(str(exc)) from None
    except (AttributeError, TypeError, KeyError):
        raise BadRequest("Not a Saga template file") from None
    raw, mapping = tpl.merge_categories(raw)
    if mapping and isinstance(raw, dict):
        for item in raw.get("display_templates") or []:
            if isinstance(item, dict) and item.get("for_categories"):
                item["for_types"] = sorted({*(item.get("for_types") or []), *(mapping[k] for k in item["for_categories"] if k in mapping)})
                item.pop("for_categories")
    try:
        tpl.check(raw)
    except tpl.TemplateError as exc:
        raise BadRequest(str(exc)) from None
    return raw


def _with_needed_modules(doc: dict, ruleset, used: list[str], before: Any) -> tuple[Any, list[str]]:
    """Plan 121: archetypes the Saga's characters have that sit in modules the document keeps off: those modules
    are turned on in `doc` (with the ones they require). A module with a declaration goes on only if this Saga had
    already made it. Returns (the ruleset to check, the names of the modules turned on)."""
    lost = [key for key in used if key not in ruleset.archetypes]
    modules = doc.get("modules")
    if not lost or not isinstance(modules, list) or not modules:
        return ruleset, []
    try:  # everything on: where each archetype lives
        whole = tpl.check({**doc, "modules": [{**m, "on": True, "declared": True} for m in modules if isinstance(m, dict)]})
    except tpl.TemplateError:
        return ruleset, []
    by_key = {m.get("key"): m for m in modules if isinstance(m, dict)}
    need, queue = [], [whole.archetypes[key].module for key in lost if key in whole.archetypes]
    while queue:
        key = queue.pop()
        module = by_key.get(key)
        if module is None or key in need or module.get("on"):
            continue
        need.append(key)
        queue.extend(module.get("requires") or [])
    if not need:
        return ruleset, []
    declared = {m.get("key") for m in (before or []) if isinstance(m, dict) and m.get("declared")}
    for key in need:
        module = by_key[key]
        if module.get("declaration") and key not in declared:
            raise BadRequest(f"Characters of this Saga use {module.get('name')!r}, a module of the file that needs its declaration made")
    doc["modules"] = [{**m, "on": True, "declared": bool(m.get("declaration"))} if m.get("key") in need else m for m in modules]
    return tpl.check(doc), [by_key[key].get("name") or key for key in reversed(need)]


def _merged(db: Session, saga: Saga, raw: Any, modes: Any) -> tuple[dict, dict, dict[str, str], list[str]]:
    """A file joined into the Saga's template by its parts' modes: (the Saga's new document, the file as a flat
    document, the modes, the names of the file's modules turned on because this Saga's characters use them).
    Checked: the result is a valid template that keeps the types the Saga uses."""
    try:
        present = parts_rules.parts_in(raw)
        chosen = parts_rules.clean_modes(modes, present)
        theirs = parts_rules.flat(raw)
    except parts_rules.PartsError as exc:
        raise BadRequest(str(exc)) from None
    except (AttributeError, TypeError, KeyError):
        raise BadRequest("Not a Saga template file") from None
    if not isinstance(theirs, dict) or theirs.get("format") not in (None, tpl.FORMAT) or not present:
        raise BadRequest("Not a Saga template file")
    if "rules" in present:
        theirs = parse_file(theirs)  # a whole template: checked on its own (and older files' categories merged)
    if all(mode == "skip" for mode in chosen.values()):
        raise BadRequest("Nothing to import: every part is skipped")
    try:
        template_art.strip(theirs, files=True, art=False)  # a file names its own pictures, never a Saga's uploads
        doc = parts_rules.merge(document(saga), theirs, chosen)
        if chosen.get("art") == "add":  # plan 110: what the Saga has without a picture takes the file's too
            template_art.take(doc, theirs)
        else:
            template_art.strip(doc)
        ruleset = tpl.check(doc)
        ruleset, turned_on = _with_needed_modules(doc, ruleset, list(_archetype_counts(db, saga.id)), (saga.template or {}).get("modules"))
    except (AttributeError, TypeError, KeyError):
        raise BadRequest("Not a Saga template file") from None
    except (tpl.TemplateError, parts_rules.PartsError) as exc:
        reason = str(exc).removeprefix("This template isn't valid: ")
        raise BadRequest(f"These parts don't fit this Saga's template: {reason}") from None
    new_types = tpl.type_keys(doc)
    for kind, types in _usage(db, saga.id).items():
        missing = [t for t in types if t not in new_types.get(kind, set())]
        if missing:
            raise BadRequest(f"The file has no {kind} type {missing[0]!r}, used in this Saga")
    lost = [key for key in _archetype_counts(db, saga.id) if key not in ruleset.archetypes]
    if lost:
        raise BadRequest(f"The file has no archetype {lost[0]!r}, which characters of this Saga have")
    doc["key"] = saga.ruleset_key  # keeps the Saga's origin
    return doc, theirs, chosen, turned_on


def import_preview(db: Session, member: SagaMember, raw: Any, modes: Any = None) -> dict:
    """Plan 99: what a file holds, part by part, and whether these choices would work (nothing is changed)."""
    require_admin(member)
    saga = get_saga(db, member.saga_id)
    try:
        present = parts_rules.parts_in(raw)
        summary = parts_rules.summary(raw)
        chosen = parts_rules.clean_modes(modes, present)
    except parts_rules.PartsError as exc:
        raise BadRequest(str(exc)) from None
    except (AttributeError, TypeError, KeyError):
        raise BadRequest("Not a Saga template file") from None
    if not present:
        raise BadRequest("Not a Saga template file")
    problem, turned_on = None, []
    try:
        turned_on = _merged(db, saga, raw, chosen)[3]
    except BadRequest as exc:
        problem = str(exc)
    # `modules_on`: the file's modules that go on because this Saga's characters have what they hold
    return {"name": str((raw or {}).get("name") or "") if isinstance(raw, dict) else "", "parts": present, "summary": summary,
            "modes": chosen, "problem": problem, "modules_on": turned_on}


def import_into(db: Session, member: SagaMember, raw: Any, modes: Any = None) -> dict:
    """A file into the Saga, part by part (plan 99): each part skipped, added (what the Saga lacks) or replacing the
    Saga's. Without `modes`: the file's rules and game replace the Saga's; its display templates, fog presets, EFX
    environments, Stages and groups are added where the Saga has none of the name, and its pictures come along. The
    result says the pictures left out (`skipped_pictures`: broken, or over the upload limits). Replacing never touches a Stage
    or a group (they hold what the Saga plays with): those are only added. Types and archetypes still used by the
    Saga must stay."""
    require_admin(member)
    saga = get_saga(db, member.saga_id)
    doc, theirs, chosen, turned_on = _merged(db, saga, raw, modes)
    # Plan 110: the file's pictures that the new template names become this Saga's uploads
    pictures = art_svc.settle(db, saga, doc, theirs.get("art") if chosen.get("art") == "add" else None, member.id)
    _save(db, saga, doc)
    db.flush()
    added = apply_extras(db, saga, theirs, chosen)
    added["pictures"] += pictures["pictures"]
    db.commit()
    return {**get(db, member), "added": added, "skipped_pictures": pictures["skipped"], "modules_on": turned_on}


def apply_extras(db: Session, saga: Saga, raw: dict, modes: dict[str, str] | None = None) -> dict:
    """Display templates, fog presets, EFX environments, character groups and Stages from a file (or a built-in
    template), those the Saga lacks (by name); a template becomes the default of the types the file says. Stages
    come last: their Sets point to the rest by name. Plan 99, `modes`: the display part and the starting part each
    skipped, added, or replacing (display templates, fog presets and environments of the same name take the file's;
    Stages and groups are only ever added). Plan 110: a new Saga's template pictures come from the file's art part."""
    from services.template_extras import apply_environments, apply_groups, apply_stages

    modes = modes or {"display": "add", "starting": "add"}
    added = {"display_templates": 0, "fog_presets": 0, "environments": 0, "action_effects": 0, "groups": 0, "stages": 0, "replaced": 0, "pictures": 0}
    if isinstance(saga.template, dict) and (template_art.art_keys(saga.template) or template_art.file_ids(saga.template)):
        # Plan 110, a Saga just made from a file or a built-in template: the pictures its template names in the file
        # become its uploads (an import settled its own before saving: nothing is left to do then)
        doc = clone(saga.template)
        added["pictures"] = art_svc.settle(db, saga, doc, raw.get("art"))["pictures"]
        if doc != saga.template:
            saga.template = doc
            saga.template_version = (saga.template_version or 1) + 1
            db.flush()
    ruleset = ruleset_for(db, saga.id)
    existing = {(t.kind, t.name.lower()): t for t in db.scalars(select(DisplayTemplate).where(DisplayTemplate.saga_id == saga.id)).all()}
    names = {(t.kind, t.name.lower()) for t in db.scalars(select(DisplayTemplate).where(DisplayTemplate.saga_id == saga.id)).all()}
    defaults = dict(saga.display_defaults or {})
    try:
        older = int(raw.get("format_version") or 1) < 2
    except (TypeError, ValueError):
        older = True
    for item in (raw.get("display_templates") or []) if modes.get("display", "skip") != "skip" else []:
        if not isinstance(item, dict) or item.get("kind") not in ("character", "item") or not isinstance(item.get("config"), dict):
            continue
        name = str(item.get("name") or "Template").strip()[:120]
        same = existing.get((item["kind"], name.lower()))
        if (item["kind"], name.lower()) in names and (modes.get("display") != "replace" or same is None):
            continue
        config = display.upgrade(item["config"])
        if item["kind"] == "character" and older:  # it showed its conditions without placing them: placed where they showed
            config = display.with_conditions(config)
        if same is not None:  # replacing: the Saga's template of that name takes the file's looks
            same.config = config
            made = same
            added["replaced"] += 1
        else:
            made = DisplayTemplate(saga_id=saga.id, kind=item["kind"], name=name, config=config)
            db.add(made)
            db.flush()
            names.add((item["kind"], name.lower()))
            added["display_templates"] += 1
        kind_defaults = dict(defaults.get(item["kind"]) or {})
        for type_key in item.get("for_types") or []:
            if (item["kind"], type_key) in ruleset.types:
                kind_defaults[type_key] = made.id
        defaults[item["kind"]] = kind_defaults
    saga.display_defaults = defaults
    starting = modes.get("starting", "skip")
    if starting == "skip":
        db.flush()
        return added
    presets = {p.name.lower(): p for p in db.scalars(select(FogPreset).where(FogPreset.saga_id == saga.id)).all()}
    for item in raw.get("fog_presets") or []:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()[:80]
        if not name or (name.lower() in presets and starting != "replace"):
            continue
        try:
            look = fog.update(fog.DEFAULT_LOOK, item.get("look") or {})
        except fog.FogError:
            continue
        if name.lower() in presets:
            presets[name.lower()].look = look
            added["replaced"] += 1
            continue
        made_preset = FogPreset(saga_id=saga.id, name=name, look=look)
        db.add(made_preset)
        presets[name.lower()] = made_preset
        added["fog_presets"] += 1
    db.flush()
    new, replaced = apply_environments(db, saga, raw, replace=starting == "replace")
    added["environments"] = new
    added["replaced"] += replaced
    from services.template_extras import apply_action_effects

    new, replaced = apply_action_effects(db, saga, raw, replace=starting == "replace")
    added["action_effects"] = new
    added["replaced"] += replaced
    added["groups"] = apply_groups(db, saga, raw)
    added["stages"] = apply_stages(db, saga, raw)
    return added

