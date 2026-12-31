"""Display templates (how characters and items are displayed), each type's default template, and sheets.
Items show as their sheet only (their page and view).

The rules live in domain/display.py; this module loads and saves templates and renders sheets and previews.
See docs/implementation/04-display-templates.md.
"""
import copy
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from infrastructure.config.settings import settings
from domain import display
from domain.ruleset import AttributeDef, Ruleset, TypeDef
from domain.visibility import Viewer, rule_allows
from models import DisplayTemplate, Resource, Saga, SagaMember, StageSet
from services.access import get_saga, require_admin, viewer_for
from services.errors import BadRequest, NotFound
from services.resources import _get as get_resource_row
from services.resources import _is_player, can_see_resource, controller_ids, player_name, ruleset_for, shown_name, with_stand_in
from services.security import signed_file_url

KIND = "character"
KINDS = ("character", "item")  # kinds with display templates


def _ensure(db: Session, saga: Saga, ruleset: Ruleset, kind: str = KIND, existing: set[int] | None = None) -> bool:
    """First use: the Saga template's starting content, then one built-in template per type still without a
    default (plan 40: a character type's default is its category's of before)."""
    from services.characters import ensure_template

    ensure_template(db, saga)
    defaults = dict(saga.display_defaults or {})
    kind_defaults = dict(defaults.get(kind) or {})
    if existing is None:  # (a caller that read the Saga's templates already gives their ids)
        existing = {t.id for t in db.scalars(select(DisplayTemplate).where(DisplayTemplate.saga_id == saga.id)).all()}
    changed = False
    for (type_kind, type_key), type_def in ruleset.types.items():
        if type_kind != kind or kind_defaults.get(type_key) in existing:
            continue
        template = DisplayTemplate(saga_id=saga.id, kind=kind, name=type_def.name,
                                   config=display.builtin_config(type_def, display.PALETTE[len(existing) % len(display.PALETTE)], kind))
        db.add(template)
        db.flush()
        existing.add(template.id)
        kind_defaults[type_key] = template.id
        changed = True
    if changed:
        defaults[kind] = kind_defaults
        saga.display_defaults = defaults
        db.commit()
    return changed


class DisplayBook:
    """A Saga's templates and groups, loaded once per render (Stages render many cards), and only when something
    asks for them (plan 115: a context is made for every command; most never look at a display)."""

    def __init__(self, db: Session, saga_id: int, ruleset: Ruleset):
        self.db = db
        self.saga_id = saga_id
        self.ruleset = ruleset
        self._colors: dict[int, str] | None = None
        self._lookup = None  # services.calculated.Lookup, made on the first calculated value
        self._read: dict | None = None  # templates, defaults
        self._groups: dict | None = None  # groups, groups_by_id, groups_of

    def _templates(self) -> dict:
        if self._read is None:
            saga = get_saga(self.db, self.saga_id)
            read = lambda: {t.id: t for t in self.db.scalars(select(DisplayTemplate).where(DisplayTemplate.saga_id == self.saga_id)).all()}  # noqa: E731
            templates = read()
            if any([_ensure(self.db, saga, self.ruleset, kind, set(templates)) for kind in KINDS]):
                templates = read()  # (a type just got its built-in template)
            self._read = {"templates": templates, "defaults": dict(saga.display_defaults or {})}
        return self._read

    def _grouped(self) -> dict:
        if self._groups is None:
            from services.characters import saga_groups

            groups = saga_groups(self.db, self.saga_id)
            of: dict[int, list] = {}
            # Player parties first, then favorites and the DM's order: a character's "first group"
            for group in sorted(groups, key=lambda g: not g.player_party):
                for link in group.members:
                    of.setdefault(link.resource_id, []).append(group)
            self._groups = {"groups": groups, "by_id": {g.id: g for g in groups}, "of": of}
        return self._groups

    templates = property(lambda self: self._templates()["templates"])
    defaults = property(lambda self: self._templates()["defaults"])
    groups = property(lambda self: self._grouped()["groups"])
    groups_by_id = property(lambda self: self._grouped()["by_id"])
    groups_of = property(lambda self: self._grouped()["of"])

    def group(self, resource: Resource, source_id: int | None = None):
        """A card's group: the one it was added with (if it still holds the character), else its first."""
        groups = self.groups_of.get(resource.id) or []
        source = self.groups_by_id.get(source_id) if source_id is not None else None
        if source is not None and source in groups:
            return source
        return groups[0] if groups else None

    def render(self, viewer: Viewer, resource: Resource, values: dict, config: dict, mode: str, seed: str, *,
               name: str | None, group=None, extra_keys: set[str] | None = None, describe=None,
               conditions: list | None = None, creature: list | None = None) -> list[dict]:
        """A character's elements in one display mode, for one viewer, every region in order. Players get only
        their view's lists (plus `extra_keys` from the DM's, for a character's controllers).
        Plan 76: its conditions (`conditions`: an instance's; else the character's own) modify its values (the
        effective ones are shown, modified ones marked with their breakdown) and show as @conditions."""
        type_def = self.ruleset.def_for(resource)
        attributes = {a.key: a for a in type_def.attributes}
        marks: dict = {}
        applied: list = []
        if resource.kind == "character":
            from services.conditions import chips, effective

            applied = conditions if conditions is not None else list(resource.conditions or [])
            values, marks = effective(self.ruleset, resource, values, applied)
        if any(a.type == "calculated" for a in type_def.attributes):  # worked out (an instance's values: its own)
            from services.calculated import Lookup, resource_values

            if self._lookup is None:  # loaded once for the whole render (a Stage has many cards)
                self._lookup = Lookup(self.db, self.ruleset, self.saga_id)
            values = {**values, **resource_values(self.db, self.ruleset, resource, values, lookup=self._lookup)}
        config = display.upgrade(config)
        colors = {"theme": None, "template": config.get("color") or display.DEFAULT_COLOR,
                  "group": group.color if group is not None else None, "player": self.frame(resource)}
        system = {"@name": name, "@category": type_def.name,  # "@category" (the element's key from before) is its type
                  "@group": group.name if group is not None else None}
        if resource.kind == "character":
            system[display.CONDITIONS] = {"creature": creature or ["character", resource.id],
                                          "chips": chips(self.ruleset, applied, viewer.is_admin)}
        # Its archetypes, all and by category ("Human"; "Warrior 4": the level when there's more than one)
        labels: dict[str, str] = {}
        if resource.kind == "character":
            shown_archetypes: dict[str, list[str]] = {}
            for picked in resource.archetypes or []:
                found = self.ruleset.archetypes.get(picked.get("key"))
                if found is not None:
                    text = f"{found.name} {picked.get('level', 1)}" if found.max_level > 1 else found.name
                    shown_archetypes.setdefault(found.category, []).append(text)
            # (a hidden category's show only where a template lists that category: skills, score increases)
            system[display.ARCHETYPES] = ", ".join(t for c in self.ruleset.archetype_categories if not c.get("hidden")
                                                   for t in shown_archetypes.get(c["key"], [])) or None
            for c in self.ruleset.archetype_categories:
                key = f"{display.ARCHETYPES}:{c['key']}"
                system[key] = ", ".join(shown_archetypes.get(c["key"], [])) or None
                labels[key] = c["name"]
        sheet = mode in display.SHEET_MODES
        if viewer.is_admin:
            regions = display.view_regions(config, mode, "dm")
            players = display.placed(config, mode, "player")
        elif extra_keys:
            regions, players = display.with_extras(config, mode, extra_keys), {}
        else:
            regions, players = display.view_regions(config, mode, "player"), {}
        items = []
        for region, elements in regions.items():
            for e in elements:
                attr = attributes.get(e["key"])
                if attr is None and not display.is_system(e["key"]):
                    continue  # a value of another type (templates are shared by types)
                if attr is not None and not display.applies(mode, attr):
                    continue
                value = values.get(attr.key) if attr is not None else system.get(display.plain(e["key"]))
                if resource.kind == "character" and display.plain(e["key"]).startswith(f"{display.ARCHETYPES}:") \
                        and display.plain(e["key"]) not in labels:
                    continue  # a category the Saga doesn't play with (plan 121: its module is off)
                if e["key"] == display.CONDITIONS and not (value or {}).get("chips"):
                    continue  # none this viewer sees: it takes no room (a card's band, a sheet's line)
                if sheet and display.is_archetypes(e["key"]) and e.get("style") == "list":
                    # A list of what it has (one category's, or all): each with what it does
                    if resource.kind != "character":
                        continue
                    category = display.plain(e["key"]).split(":", 1)[1] if ":" in e["key"] else None
                    entries = archetype_entries(self.ruleset, resource.archetypes, category)
                    if not entries:
                        continue  # nothing of this kind: the list takes no room
                    value = {"entries": entries}
                item = display.render_element(
                    e, region, attr, value, players.get(e["key"]), admin=viewer.is_admin, secret=settings.jwt_secret_key,
                    seed=f"{seed}:{e['key']}", colors=colors, describe=describe, labels=labels)
                if item is not None:  # not shown now (discrete icons hidden while full)
                    if attr is not None and attr.key in marks:
                        mod = self._mod(marks[attr.key], viewer)
                        if mod is not None:
                            item["mod"] = mod
                    items.append(item)
        return display.tidy_sheet(items) if sheet else items

    def _mod(self, mark: dict, viewer: Viewer) -> dict | None:
        """Plan 76: a modified value's mark: up or down, and its breakdown as this viewer may see it."""
        from domain import conditions as rules
        from services.conditions import defs_of

        defs = defs_of(self.ruleset)
        base, value = mark["base"], mark["value"]
        shown = lambda a: rules.visible(a, defs.get(a.get("key") or ""), viewer.is_admin)  # noqa: E731
        if not any(shown(a) for _, _, a in mark["parts"]):
            return None  # only conditions this viewer doesn't see: the value shows plain
        return {"dir": "up" if value > base else "down" if value < base else "same", "text": rules.breakdown(mark, shown)}

    def template_for(self, resource: Resource, override: dict | None = None) -> tuple[int | None, str, dict]:
        """(id, name, config) of the template for a resource: the Set's choice for its type, else its type's
        default, else the type's built-in one."""
        override = override or {}
        candidates = (override.get(resource.type), (self.defaults.get(resource.kind) or {}).get(resource.type))
        for template_id in candidates:
            template = self.templates.get(template_id) if template_id is not None else None
            if template is not None and template.kind == resource.kind:
                return template.id, template.name, template.config or {}
        type_def = self.ruleset.def_for(resource)
        return None, type_def.name, display.builtin_config(type_def, kind=resource.kind)

    def sheet(self, viewer: Viewer, resource: Resource, template_id: int | None = None) -> dict:
        """A resource's sheet for a viewer, in a template of its kind (None: its default)."""
        override = {resource.type: template_id} if template_id is not None else None
        return render_sheet(self.db, viewer, self.ruleset, self, resource, override)

    def template_for_id(self, resource: Resource, template_id: int | None) -> tuple:
        """(id, name, config) of a chosen template of the resource's kind, else its default."""
        template = self.templates.get(template_id) if template_id is not None else None
        if template is not None and template.kind == resource.kind:
            return template.id, template.name, template.config or {}
        return self.template_for(resource)

    def template_choices(self, kind: str) -> list[dict]:
        return [{"id": t.id, "name": t.name} for t in sorted(self.templates.values(), key=lambda t: t.name.lower()) if t.kind == kind]

    def frame(self, resource: Resource) -> str:
        """The colour of its token and of its cards' and sheets' frames (services/resources.token_color)."""
        from services.access import member_colors
        from services.resources import token_color

        if self._colors is None:
            self._colors = member_colors(self.db, self.saga_id)
        return token_color(self.ruleset, resource, self._colors)

    def token(self, viewer: Viewer, resource: Resource, name: str | None) -> dict:
        """A character's token for a viewer: its template's border style, its frame colour, and the values its
        template places on and around it (the Token mode)."""
        _, _, config = self.template_for(resource)
        group = self.group(resource)
        frame = self.frame(resource)
        return {"style": display.token_style(config), "color": frame,
                "border": display.border(config, "token", frame, group.color if group is not None else None),  # plan 59
                "values": self.render(viewer, resource, resource.attributes or {}, config, "token", str(resource.id),
                                      name=name, group=group)}

    def template_color(self, template_id: int | None) -> str:
        template = self.templates.get(template_id) if template_id is not None else None
        return display.upgrade(template.config if template else None).get("color") or display.DEFAULT_COLOR


def _fact(value) -> str:
    """A value of an archetype's own data, as it is read: text, a number, or a list of them."""
    if isinstance(value, list):
        return ", ".join(str(v).strip() for v in value if isinstance(v, (str, int, float)) and not isinstance(v, bool))
    if isinstance(value, bool) or not isinstance(value, (str, int, float)):
        return ""
    return str(value).strip()


def archetype_facts(category: dict | None, data: dict | None) -> list[dict]:
    """What a category shows of an archetype's own data (plan 124: a spell's range): [{name, value}], what the
    archetype doesn't have left out."""
    out = []
    for fact in (category or {}).get("facts") or []:
        value = _fact((data or {}).get(fact["key"]))
        if value:
            out.append({"name": fact["name"], "value": value[:200]})
    return out


def in_order(ruleset: Ruleset, picked: list | None, category: dict | None) -> list:
    """A character's picks as a list of one category shows them: by the data its category orders them by (plan 129:
    spells by level), numbers before words, then by name; as they were picked when it names none."""
    key = (category or {}).get("order")
    if not key:
        return list(picked or [])

    def place(pick):
        found = ruleset.archetypes.get(pick.get("key"))
        value = (found.data or {}).get(key) if found else None
        number = isinstance(value, (int, float)) and not isinstance(value, bool)
        return (0 if number else 1, value if number else 0, "" if number else str(value or "").lower(),
                found.name.lower() if found else "")
    return sorted(picked or [], key=place)


def archetype_entries(ruleset: Ruleset, picked: list | None, category: str | None = None) -> list[dict]:
    """A character's archetypes as entries to read (one category's, or all but the hidden categories'): each
    archetype's own text, then each feature its level reaches, with how it's used."""
    names = {c["key"]: c["name"] for c in ruleset.archetype_categories}
    hidden = {c["key"] for c in ruleset.archetype_categories if c.get("hidden")}
    books = {c["key"] for c in ruleset.archetype_categories if c.get("book")}
    categories = {c["key"]: c for c in ruleset.archetype_categories}
    out: list[dict] = []
    for pick in in_order(ruleset, picked, categories.get(category) if category is not None else None):
        found = ruleset.archetypes.get(pick.get("key"))
        if found is None or (found.category != category if category is not None else found.category in hidden):
            continue
        level = pick.get("level", 1)
        leveled = found.max_level > 1
        reached = [f for f in found.features or [] if (f.get("level") or 1) <= level]
        group = names.get(found.category, "")
        if found.text or not reached:
            entry = {"id": found.key, "name": f"{found.name} {level}" if leveled else found.name, "group": group,
                     "note": found.description or "", "activation": found.activation or "", "text": found.text or ""}
            if found.category in books:  # plan 122: used from the sheet (a spell is cast)
                own = (found.data or {}).get("level")
                entry["use"] = {"key": found.key, "category": found.category, "level": own if isinstance(own, int) else 0}
            facts = archetype_facts(categories.get(found.category), found.data)
            if facts:  # plan 128: read on the sheet with what its category shows of it
                entry["facts"] = facts
            out.append(entry)
        for i, feature in enumerate(reached):
            out.append({"id": f"{found.key}:{i}", "name": feature.get("name") or "", "group": group,
                        "note": f"{found.name} · level {feature.get('level') or 1}" if leveled else found.name,
                        "activation": feature.get("activation") or "", "text": feature.get("text") or ""})
    return out


# -- templates ----------------------------------------------------------------


def _out(template: DisplayTemplate, defaults: dict) -> dict:
    """A template, with the types it's the default of (`defaults`: the Saga's, by kind then type)."""
    default_for = sorted(key for key, tid in (defaults.get(template.kind) or {}).items() if tid == template.id)
    return {"id": template.id, "kind": template.kind, "name": template.name, "config": display.upgrade(template.config),
            "default_for": default_for,
            "created_at": template.created_at.isoformat() if template.created_at else None}


def _template(db: Session, member: SagaMember, template_id: int) -> DisplayTemplate:
    template = db.get(DisplayTemplate, template_id)
    if template is None or template.saga_id != member.saga_id:
        raise NotFound("Template not found")
    return template


def list_templates(db: Session, member: SagaMember) -> dict:
    require_admin(member)
    saga = get_saga(db, member.saga_id)
    for kind in KINDS:
        _ensure(db, saga, ruleset_for(db, member.saga_id), kind)
    templates = db.scalars(select(DisplayTemplate).where(DisplayTemplate.saga_id == saga.id)
                           .order_by(DisplayTemplate.name)).all()
    defaults = saga.display_defaults or {}
    return {
        "templates": [_out(t, defaults) for t in templates],
        "defaults": defaults,
        "limits": {"max_header": display.MAX_HEADER, "region_limits": display.REGION_LIMITS},
    }


def create_template(db: Session, member: SagaMember, name: str, copy_from: int | None, kind: str = KIND) -> dict:
    require_admin(member)
    if kind not in KINDS:
        raise BadRequest(f"Templates are for {list(KINDS)}")
    name = (name or "").strip()[:120] or "New template"
    count = db.scalar(select(func.count()).select_from(DisplayTemplate).where(DisplayTemplate.saga_id == member.saga_id)) or 0
    if copy_from is not None:
        source = _template(db, member, copy_from)
        kind = source.kind
        config = copy.deepcopy(display.upgrade(source.config))
    else:
        # Blank: the DM sees every value, players only the names, until the DM adds them
        config = display.blank_config(_kind_attributes(ruleset_for(db, member.saga_id), kind, archetypes=False),
                                      display.PALETTE[count % len(display.PALETTE)], kind)
    template = DisplayTemplate(saga_id=member.saga_id, kind=kind, name=name, config=config)
    db.add(template)
    db.commit()
    return _out(template, get_saga(db, member.saga_id).display_defaults or {})


def _kind_attributes(ruleset: Ruleset, kind: str = KIND, archetypes: bool = True) -> list[AttributeDef]:
    """Every attribute of the kind's types, once each, in ruleset order (a template serves every type); for
    characters, their archetypes' variables too (a class's resource: a character has it with the archetype)."""
    seen: dict[str, AttributeDef] = {}
    for (type_kind, _), type_def in ruleset.types.items():
        if type_kind == kind:
            for attr in type_def.attributes:
                seen.setdefault(attr.key, attr)
    if kind == KIND and archetypes:
        for archetype in ruleset.archetypes.values():
            for attr in archetype.variables:
                seen.setdefault(attr.key, attr)
        for attr in ruleset.dormant_variables():  # plan 121: of modules that are off: their elements stay
            seen.setdefault(attr.key, attr)
    return list(seen.values())


def update_template(db: Session, member: SagaMember, template_id: int, name: str | None, modes: dict | None,
                    color: str | None = None, token_style: str | None = None, visual: dict | None = None) -> dict:
    require_admin(member)
    template = _template(db, member, template_id)
    if name is not None:
        if not name.strip():
            raise BadRequest("A template needs a name")
        template.name = name.strip()[:120]
    if modes is not None or color is not None or token_style is not None or visual is not None:
        changes: dict = {}
        if visual is not None:
            changes["visual"] = visual
        if modes is not None:
            changes["modes"] = modes
        if color is not None:
            changes["color"] = color
        if token_style is not None:
            changes["token_style"] = token_style
        attributes = {a.key: a for a in _kind_attributes(ruleset_for(db, member.saga_id), template.kind)}
        try:
            template.config = display.merge_config(template.config, changes, attributes)
        except display.TemplateError as exc:
            raise BadRequest(str(exc)) from None
    db.commit()
    return _out(template, get_saga(db, member.saga_id).display_defaults or {})


def delete_template(db: Session, member: SagaMember, template_id: int) -> None:
    """Not while it's a type's default (pick another first): Sets that used it go back to the default."""
    require_admin(member)
    template = _template(db, member, template_id)
    saga = get_saga(db, member.saga_id)
    if template.id in ((saga.display_defaults or {}).get(template.kind) or {}).values():
        raise BadRequest("This template is a default: pick another default first")
    db.delete(template)
    db.commit()


def set_default(db: Session, member: SagaMember, kind: str, type_key: str | None, template_id: int | None) -> dict:
    """A type's default template (characters and items)."""
    require_admin(member)
    saga = get_saga(db, member.saga_id)
    defaults = dict(saga.display_defaults or {})
    template = _template(db, member, template_id) if template_id is not None else None
    if template is None:
        raise BadRequest("Pick a template")
    if template.kind != kind:
        raise BadRequest("This template is for another kind")
    if (kind, type_key) not in ruleset_for(db, member.saga_id).types:
        raise BadRequest(f"Unknown type {kind}/{type_key}")
    defaults[kind] = {**(defaults.get(kind) or {}), type_key: template.id}
    defaults.pop("categories", None)  # before plan 40
    saga.display_defaults = defaults
    db.commit()
    return defaults


def stages_with_cards(db: Session, saga_id: int) -> set[int]:
    """Stages that show characters through templates (for real-time updates after a template change)."""
    from models import Stage

    rows = db.scalars(select(StageSet.stage_id).join(Stage, Stage.id == StageSet.stage_id)
                      .where(Stage.saga_id == saga_id, StageSet.type == "actors_scene")).all()
    return set(rows)


# -- sheets -------------------------------------------------------------------


def _describer(db: Session, viewer: Viewer, ruleset: Ruleset, saga_id: int):
    """Turns references into names the viewer may see (members, items...)."""
    def names_of_resources(ids: list[int]) -> list[str]:
        rows = db.scalars(select(Resource).where(Resource.saga_id == saga_id, Resource.id.in_(ids))).all()
        return [shown_name(viewer, r, controller_ids(ruleset, r, viewer)) or "???"
                for r in rows if can_see_resource(viewer, ruleset, r)]

    def names_of_members(ids: list[int]) -> list[str]:
        from services.access import member_name

        rows = db.scalars(select(SagaMember).where(SagaMember.saga_id == saga_id, SagaMember.id.in_(ids))).all()
        return [member_name(m) for m in rows]

    def describe(attr: AttributeDef, value: Any) -> Any:
        if value is None:
            return None
        if attr.type == "member_ref":
            return names_of_members(value if isinstance(value, list) else [value])
        if attr.type == "resource_ref":
            return names_of_resources(value if isinstance(value, list) else [value])
        if attr.type == "list":
            if (attr.of or {}).get("type") == "resource_ref":
                return names_of_resources([int(v) for v in value])
            if (attr.of or {}).get("type") == "member_ref":
                return names_of_members([int(v) for v in value])
            return [str(v) for v in value]
        return value

    return describe


def _picture(type_def: TypeDef, values: dict) -> dict | None:
    portrait_attr = type_def.picture()
    portrait = values.get(portrait_attr.key) if portrait_attr else None
    if portrait and portrait.get("file_id"):
        return {"url": signed_file_url(portrait["file_id"]), "face": portrait.get("face"), "fill": portrait.get("fill")}
    return None


def render_sheet(db: Session, viewer: Viewer, ruleset: Ruleset, book: DisplayBook, resource: Resource,
                 override: dict | None = None, config: dict | None = None, instance: dict | None = None,
                 actor_id: int | None = None, source_group: int | None = None, conditions: list | None = None) -> dict:
    """A character's sheet for one viewer: its elements, and the look its template gives it (the client draws it
    for the screen or for paper). For an instance (a Stage actor of an instanceable character), its own values and number."""
    type_def = ruleset.def_for(resource)
    template_id, template_name, template_config = book.template_for(resource, override)
    if config is not None:
        template_config = config
    values = with_stand_in(ruleset, resource, {**(resource.attributes or {}), **((instance or {}).get("values") or {})})
    seed_base = f"{resource.id}:{actor_id}" if instance else f"{resource.id}"
    controllers = controller_ids(ruleset, resource, viewer)
    describe = _describer(db, viewer, ruleset, resource.saga_id)
    # Their own character: what the ruleset lets them see, even where the players' view leaves it out
    extra = None
    if not viewer.is_admin and viewer.member_id in controllers:
        extra = {a.key for a in type_def.attributes if rule_allows(viewer, a.view, controllers)}
    name = shown_name(viewer, resource, controllers)
    number = (instance or {}).get("number")
    shown = f"{name} {number}" if number and name else name
    group = book.group(resource, source_group)

    # Plan 76: an instance's conditions are its card's (`conditions`, or the instance's own)
    own = conditions if conditions is not None else (instance or {}).get("conditions") if instance else None
    creature = ["instance", actor_id] if instance and actor_id else None

    def items(mode: str) -> list[dict]:
        return book.render(viewer, resource, values, template_config, mode, seed_base, name=shown, group=group,
                           extra_keys=extra, describe=describe, conditions=own, creature=creature)

    frame = book.frame(resource)
    look = display.sheet_look(template_config)
    look["title_color"] = {"theme": None, "group": group.color if group is not None else None,
                           "template": display.upgrade(template_config).get("color") or display.DEFAULT_COLOR,
                           "player": frame}[look["title_color"]]
    sheet = {
        "resource_id": resource.id,
        "name": shown,
        "instance": number,
        "type": resource.type,
        "type_name": type_def.name,
        "category_name": type_def.name,  # its type's name (the key from before plan 40)
        "picture": _picture(type_def, values),
        "template": {"id": template_id, "name": template_name},
        "color": group.color if group is not None else None,
        "informative": items("informative"),
        "look": look,
        "frame": frame,  # its frame's colour: its player's (several: white; none: black)
        # Plan 59: the sheet's border (style, colour, width)
        "borders": {mode: display.border(template_config, mode, frame, group.color if group is not None else None)
                    for mode in display.SHEET_MODES},
        # Numbers and counters this viewer may change from the sheet (plan 58): the ruleset's edit rules (the DM: all);
        # an instance's own values: the DM only; calculated ones never
        "editable": [a.key for a in type_def.attributes if a.type in ("counter", "number")
                     and (viewer.is_admin or (instance is None and rule_allows(viewer, a.edit, controllers, edit=True)))],
    }
    # Plan 120: whose rolls its values are: the DM's and its players in control
    sheet["rolls"] = viewer.is_admin or viewer.member_id in controllers
    if viewer.is_admin:
        # Plan 120: a player's character: the DM asks its player for a roll instead of rolling it
        sheet["has_player"] = any(_is_player(resource, i) for i in controllers)
        sheet["real_name"] = f"{resource.name} {number}" if number else resource.name
        sheet["player_name"] = player_name(resource)
    return sheet


def sheet(db: Session, member: SagaMember, resource_id: int, set_id: int | None, actor_id: int | None = None) -> dict:
    ruleset = ruleset_for(db, member.saga_id)
    viewer = viewer_for(db, member)
    resource = get_resource_row(db, member.saga_id, resource_id)
    if not can_see_resource(viewer, ruleset, resource):
        # A character revealed on the live Stage can be opened from its card even if its page isn't shared
        if not _shown_on_live_stage(db, member, viewer, resource.id):
            raise NotFound("Resource not found")
    override = None
    if set_id is not None:
        stage_set = db.get(StageSet, set_id)
        if stage_set is not None and stage_set.stage.saga_id == member.saga_id:
            override = (stage_set.config or {}).get("templates")
    instance, source_group = None, None
    if actor_id is not None:
        from models import StageActor

        actor = db.get(StageActor, actor_id)
        if actor is not None and actor.resource_id == resource.id and actor.stage_set.stage.saga_id == member.saga_id:
            instance = (actor.config or {}).get("instance")
            source_group = (actor.config or {}).get("group_id")
    return render_sheet(db, viewer, ruleset, DisplayBook(db, member.saga_id, ruleset), resource, override,
                        instance=instance, actor_id=actor_id if instance else None, source_group=source_group)


def _shown_on_live_stage(db: Session, member: SagaMember, viewer: Viewer, resource_id: int) -> bool:
    from domain.visibility import can_see

    saga = get_saga(db, member.saga_id)
    if saga.live_stage_id is None:
        return False
    sets = db.scalars(select(StageSet).where(StageSet.stage_id == saga.live_stage_id)).all()
    return any(can_see(viewer, s.visibility) and any(a.resource_id == resource_id and can_see(viewer, a.visibility)
                                                     for a in s.actors) for s in sets)


# -- preview ------------------------------------------------------------------


def preview(db: Session, member: SagaMember, template_id: int, resource_id: int) -> dict:
    """What a character looks like with this template, for the DM and for a plain player (no custom groups)."""
    require_admin(member)
    from services.access import default_group_ids
    from set_types import RenderContext, get_set_type

    template = _template(db, member, template_id)
    resource = get_resource_row(db, member.saga_id, resource_id)
    if resource.kind != template.kind:
        raise BadRequest("This template is for another kind")
    ruleset = ruleset_for(db, member.saga_id)
    book = DisplayBook(db, member.saga_id, ruleset)
    players_group = default_group_ids(db, member.saga_id).get("players")
    viewers = {
        "dm": viewer_for(db, member),
        "player": Viewer(member_id=0, role="player", group_ids=frozenset({players_group} if players_group else set())),
    }
    panel = get_set_type("actors_scene")
    result: dict = {"cards": {}, "sheet": {}}
    for view, viewer in viewers.items():
        ctx = RenderContext(viewer=viewer, ruleset=ruleset, secret=settings.jwt_secret_key, displays=book)
        result["cards"][view] = {  # items have no cards (yet)
            style: panel.preview_card(ctx, resource, template.config or {}, style) for style in display.CARD_MODES + display.STANDEE_MODES
        } if resource.kind == KIND else {}
        result["sheet"][view] = render_sheet(db, viewer, ruleset, book, resource, config=template.config or {})
        if resource.kind == KIND:
            from services.locations import resource_icon
            from services.resources import shown_name

            config = template.config or {}
            result.setdefault("token", {})[view] = {
                "style": display.token_style(config), "color": book.frame(resource), "name": shown_name(viewer, resource),
                "border": display.border(config, "token", book.frame(resource), getattr(book.group(resource), "color", None)),
                "icon": resource_icon(ruleset, viewer, resource),
                "values": book.render(viewer, resource, resource.attributes or {}, config, "token", str(resource.id),
                                      name=shown_name(viewer, resource), group=book.group(resource)),
            }
    return result
