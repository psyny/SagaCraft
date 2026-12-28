"""Saga resources (characters, items, ...) shaped by the Saga's ruleset, and uploaded files."""
import dataclasses
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from domain.archetypes import MAX_PER_CHARACTER
from domain.ruleset import AttributeDef, AttributeValueError, Ruleset, default_value, get_ruleset, validate_block
from domain.visibility import Viewer, can_see, is_shared, rule_allows
from models import Resource, Saga, SagaMember, StoredFile
from services.access import check_visibility, get_saga, require_admin, viewer_for
from services.errors import BadRequest, Forbidden, NotFound
from services.folders import folder_for
from services.security import signed_file_url

_SAGA_RULESETS: dict[tuple, Ruleset] = {}


# A change that leaves a document's subject as it is (plan 88)
UNCHANGED: Any = object()


def builds(ruleset: Ruleset, viewer: Viewer, resource: Resource, controllers: set[int]) -> bool:
    """Who gets a character's build: the DM and its players (who change it while a token from the DM has its
    choices open: plan 105)."""
    if resource.kind != "character":
        return False
    return viewer.is_admin or (viewer.role == "player" and viewer.member_id in controllers)


def writes_document(viewer: Viewer, resource: Resource, controllers: set[int]) -> bool:
    """Plan 88: a player who owns a document writes it (title, icon, pages, subject), shares it and deletes it,
    whatever the Saga template's rules."""
    return resource.kind == "document" and viewer.role == "player" and viewer.member_id in controllers


def ruleset_for(db: Session, saga_id: int) -> Ruleset:
    """The Saga's ruleset: its own Saga template (parsed once per version), else the built-in one."""
    return ruleset_of(get_saga(db, saga_id))


def ruleset_of(saga: Saga) -> Ruleset:
    """ruleset_for, given the Saga (an inactive one too: System → Sagas reads its numbers)."""
    if saga.template is None:
        return get_ruleset(saga.ruleset_key)
    key = (saga.id, str(saga.created_at), saga.template_version or 1)  # created_at: a reset database reuses ids
    ruleset = _SAGA_RULESETS.get(key)
    if ruleset is None:
        from services.saga_templates import with_app_kinds

        ruleset = Ruleset(with_app_kinds(saga.template, saga.ruleset_key))
        if len(_SAGA_RULESETS) > 200:
            _SAGA_RULESETS.clear()
        _SAGA_RULESETS[key] = ruleset
    return ruleset


def keep_ruleset(saga: Saga, doc: dict, ruleset: Ruleset) -> None:
    """A template just checked and saved: its ruleset is the Saga's from now (ruleset_of needn't parse it again).
    Only when it is what ruleset_of would make of it: the same document, under its own key."""
    from services.saga_templates import with_app_kinds

    if saga.template is doc and doc.get("key") and ruleset.key == doc["key"] and with_app_kinds(doc, saga.ruleset_key) is doc:
        if len(_SAGA_RULESETS) > 200:
            _SAGA_RULESETS.clear()
        _SAGA_RULESETS[(saga.id, str(saga.created_at), saga.template_version or 1)] = ruleset


def owner_ids(ruleset: Ruleset, resource: Resource) -> set[int]:
    """Its owners: a character's controllers variable (Players in control), else the DM's Owner field."""
    type_def = ruleset.type_def(resource.kind, resource.type)
    ids: set[int] = set()
    has_controllers = False
    for attr in type_def.attributes:
        if attr.controllers:
            has_controllers = True
            value = (resource.attributes or {}).get(attr.key)
            if isinstance(value, list):
                ids.update(int(v) for v in value)
            elif isinstance(value, int):
                ids.add(value)
    if not has_controllers:
        ids.update(int(v) for v in resource.owners or [])
    return ids


DEFAULT_EDITORS = {"groups": [], "members": [], "owner": True}


def editors_of(resource: Resource) -> dict:
    """A character's who can edit (a visibility; the owners by default)."""
    return resource.editors if resource.editors is not None else DEFAULT_EDITORS


def controller_ids(ruleset: Ruleset, resource: Resource, viewer: Viewer | None = None) -> set[int]:
    """The members in control of it (the ruleset's `controllers` key): its owners, and the viewer when a
    character's who can edit names them (or one of their groups). Viewers never are."""
    editors = editors_of(resource)
    ids = owner_ids(ruleset, resource) if editors.get("owner") else set()
    ids.update(int(m) for m in editors.get("members", []))
    if viewer is not None and not viewer.is_admin and viewer.group_ids & set(editors.get("groups", [])):
        ids.add(viewer.member_id)
    if viewer is not None and viewer.role == "viewer":
        ids.discard(viewer.member_id)
    return ids


def _is_player(resource: Resource, member_id: int) -> bool:
    from sqlalchemy.orm import object_session

    db = object_session(resource)
    member = db.get(SagaMember, member_id) if db else None
    return member is not None and member.role == "player"


def effective_visibility(resource: Resource) -> dict:
    """Who sees it: its folder's visibility when the folder overrides, else its own."""
    folder = resource.folder if resource.folder_id else None
    if folder is not None and folder.visibility is not None:
        return folder.visibility
    return resource.visibility or {}


def can_see_resource(viewer: Viewer, ruleset: Ruleset, resource: Resource) -> bool:
    if can_see(viewer, effective_visibility(resource), owner_ids(ruleset, resource)):
        return True
    # A character's players in control and whoever can edit it always see it
    return resource.kind == "character" and (viewer.member_id in owner_ids(ruleset, resource)
                                             or viewer.member_id in controller_ids(ruleset, resource, viewer))


def presentation(resource: Resource) -> dict:
    shown = {"alias": None, "hide_name": False, **(resource.presentation or {})}
    shown.pop("token", None)  # the token's style is the display template's now
    shown.pop("height", None)  # read with height_of
    shown.pop("pictures", None)  # read with pictures_of
    return shown


# Plan 116: a character's height (cm), kept with how it is shown (resource.presentation["height"]): the Standee layout
# of an Actors Scene sizes its picture by it.
HEIGHT = (170, 1, 10000)  # cm: default, lowest, highest


def height_of(resource: Resource) -> float:
    value = (resource.presentation or {}).get("height")
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else HEIGHT[0]


def _with_height(resource_kind: str, cleaned: dict, raw: Any, current: dict | None) -> dict:
    """A cleaned presentation with the character's height: the one sent, else the one it had."""
    height = (current or {}).get("height")
    if resource_kind == "character" and isinstance(raw, dict) and raw.get("height") is not None:
        _, low, high = HEIGHT
        height = raw["height"]
        if isinstance(height, bool) or not isinstance(height, (int, float)) or not low <= height <= high:
            raise BadRequest(f"A character's height is from {low} to {high} cm")
        height = round(float(height), 1)
    kept = (current or {}).get("pictures")  # its pictures stay (set_pictures changes them)
    return {**cleaned, **({"height": height} if height is not None else {}), **({"pictures": kept} if kept else {})}


# Plan 116: a character's pictures. Two lists, each with one picture in use: its portraits (cards, sheets, lists) and
# its standees (the Standee layout of an Actors Scene); every picture has its own face crop, side and fill. The
# portrait in use is the value of the type's main picture variable, so everything that shows a portrait reads it
# there; a character with no portrait has its standee picture in use there instead (none either: no picture). `token`: which picture its token and round icon take, the first it has (TOKEN_SOURCES: the default order).
# Kept with how the character is shown: resource.presentation["pictures"].
# The standee in use is one of its standee pictures or one of the app's silhouettes (SILHOUETTES: each one's
# width / height), which every character has and the man's is the first choice.
TOKEN_SOURCES = ("portrait", "standee", "icon")
SILHOUETTES = {"man": 0.4022, "woman": 0.3711}
SILHOUETTE = "man"


def pictures_of(ruleset: Ruleset, resource: Resource) -> dict:
    """A character's pictures, whole: {portraits, portrait, standees, standee, token} (portrait: the file id of
    the one in use, or None; standee: the file id of the one in use, or a silhouette's name). A character saved without them has its main picture and its other pictures as
    portraits."""
    type_def = ruleset.def_for(resource)
    values = resource.attributes or {}
    stored = (resource.presentation or {}).get("pictures")
    listed = lambda raw: [dict(p) for p in raw or [] if isinstance(p, dict) and p.get("file_id")]  # noqa: E731
    if isinstance(stored, dict):
        portraits, standees = listed(stored.get("portraits")), listed(stored.get("standees"))
        portrait, standee, token = stored.get("portrait"), stored.get("standee"), stored.get("token")
    else:
        gallery = next((a for a in type_def.attributes if a.type == "image" and a.many and a.category != "icon"), None)
        portraits, standees = listed(values.get(gallery.key) if gallery else None), []
        portrait = standee = token = None
    attr = type_def.picture()
    if attr is not None:  # the portrait in use is the main picture's value
        main = values.get(attr.key)
        main = dict(main) if isinstance(main, dict) and main.get("file_id") else None
        # No portrait: the main picture is its standee picture in use, standing in for one
        stands_in = bool(main) and portrait is None and main["file_id"] == standee and any(p["file_id"] == standee for p in standees)
        if stands_in:
            main = None
        portrait = main["file_id"] if main else None
        if main:
            at = next((i for i, p in enumerate(portraits) if p["file_id"] == main["file_id"]), None)
            if at is None:
                portraits.insert(0, main)
            else:
                portraits[at] = main
    if portrait not in [p["file_id"] for p in portraits]:
        portrait = None
    if standee not in SILHOUETTES and standee not in [p["file_id"] for p in standees]:
        standee = standees[0]["file_id"] if standees else SILHOUETTE
    if not isinstance(token, list) or sorted(token) != sorted(TOKEN_SOURCES):
        token = list(TOKEN_SOURCES)
    return {"portraits": portraits, "portrait": portrait, "standees": standees, "standee": standee, "token": list(token)}


def picture_in_use(pictures: dict, kind: str) -> dict | None:
    """The portrait or the standee in use (kind: "portrait", "standee"); None with a silhouette in use."""
    return next((p for p in pictures[f"{kind}s"] if p["file_id"] == pictures[kind]), None)


def with_stand_in(ruleset: Ruleset, resource: Resource, values: dict) -> dict:
    """`values` with the main picture a character shows: one with no portrait, its standee picture in use."""
    if resource.kind != "character":
        return values
    attr = ruleset.def_for(resource).picture()
    if attr is None:
        return values
    main = values.get(attr.key)
    if isinstance(main, dict) and main.get("file_id"):
        return values
    stand = picture_in_use(pictures_of(ruleset, resource), "standee")
    return {**values, attr.key: stand} if stand else values


def sees_pictures(ruleset: Ruleset, viewer: Viewer, resource: Resource, controllers: set[int] | None = None) -> bool:
    """Who sees a character's main picture sees its pictures (the DM and its players always)."""
    controllers = controller_ids(ruleset, resource, viewer) if controllers is None else controllers
    if viewer.is_admin or viewer.member_id in controllers:
        return True
    picture = ruleset.def_for(resource).picture()
    return picture is not None and rule_allows(viewer, picture.view, controllers)


def public_pictures(ruleset: Ruleset, resource: Resource) -> dict:
    pictures = pictures_of(ruleset, resource)
    signed = lambda items: [{**p, "url": signed_file_url(p["file_id"])} for p in items]  # noqa: E731
    return {**pictures, "portraits": signed(pictures["portraits"]), "standees": signed(pictures["standees"])}


def set_pictures(db: Session, ruleset: Ruleset, resource: Resource, raw: Any) -> None:
    """Save a character's pictures as sent ({portraits, portrait, standees, standee, token}; what is left out stays):
    each picture is one of the Saga's uploads, with its settings; the portrait in use becomes the main picture."""
    from services.uploads import get_limits

    if not isinstance(raw, dict):
        raise BadRequest("pictures must be an object")
    current = pictures_of(ruleset, resource)
    limit = get_limits(db)["categories"]["character"]["max_count"]
    result = dict(current)
    for key, label in (("portraits", "Portrait pictures"), ("standees", "Standee pictures")):
        if key not in raw:
            continue
        try:
            items = validate_block({"type": "image", "many": True}, raw[key] or [], label)
        except AttributeValueError as exc:
            raise BadRequest(str(exc)) from None
        if len(items) > limit:
            raise BadRequest(f"{label}: at most {limit} pictures")
        ids = {p["file_id"] for p in items}
        sizes = {row.id: (row.width, row.height) for row in db.execute(
            select(StoredFile.id, StoredFile.width, StoredFile.height).where(StoredFile.saga_id == resource.saga_id, StoredFile.id.in_(ids)))}
        if set(sizes) != ids:
            raise BadRequest(f"{label}: unknown file")
        for picture in items:
            width, height = sizes[picture["file_id"]]
            if width and height:
                picture["ratio"] = round(width / height, 4)
        result[key] = items
    for key in ("portrait", "standee"):
        ids = [p["file_id"] for p in result[f"{key}s"]]
        wanted = raw.get(key, result[key])
        if key == "standee" and "standee" not in raw and ids and not current["standees"]:
            result[key] = ids[0]  # its first standee picture takes the silhouette's place
        elif key == "standee" and isinstance(wanted, str) and wanted in SILHOUETTES:
            result[key] = wanted
        else:  # one is in use while there is one
            result[key] = wanted if wanted in ids else (ids[0] if ids else SILHOUETTE if key == "standee" else None)
    if "token" in raw:
        if not isinstance(raw["token"], list) or sorted(map(str, raw["token"])) != sorted(TOKEN_SOURCES):
            raise BadRequest(f"A token's pictures are {', '.join(TOKEN_SOURCES)}, in the order wanted")
        result["token"] = [str(source) for source in raw["token"]]
    resource.presentation = {**(resource.presentation or {}), "pictures": result}
    attr = ruleset.def_for(resource).picture()
    if attr is not None:
        resource.attributes = {**(resource.attributes or {}), attr.key: picture_in_use(result, "portrait") or picture_in_use(result, "standee")}


def token_color(ruleset: Ruleset, resource: Resource, colors: dict[int, str]) -> str:
    """The colour of a resource's token and frames: its player's (owners who are players); several: white; none:
    black."""
    owners = sorted(m for m in owner_ids(ruleset, resource) if m in colors and _is_player(resource, m))
    return colors[owners[0]] if len(owners) == 1 else "#ffffff" if owners else "#000000"


def token_of(ruleset: Ruleset, resource: Resource, colors: dict[int, str], style: str = "gradient") -> dict:
    """A character's token: its border style (its display template's) and colour (token_color)."""
    return {"style": style, "color": token_color(ruleset, resource, colors)}


def shown_name(viewer: Viewer, resource: Resource, controllers: set[int] | None = None) -> str | None:
    """The name this viewer sees: admins and the character's controllers see the real name; others see the
    alias ("Hooded figure"), or nothing (None, shown as ???) when the name is hidden."""
    if viewer.is_admin or (controllers is not None and viewer.member_id in controllers):
        return resource.name
    return player_name(resource)


def player_name(resource: Resource) -> str | None:
    """The name players (not controlling it) see."""
    shown = presentation(resource)
    if shown["hide_name"]:
        return None
    return shown["alias"] or resource.name


def clean_presentation(raw: Any, current: dict | None = None, only: tuple[str, ...] | None = None) -> dict:
    """The name players see (alias, hide it). `only`: the keys this caller may change (players in control:
    hide_name); the rest stays as it is."""
    if not isinstance(raw, dict):
        raise BadRequest("presentation must be an object")
    result = {"alias": None, "hide_name": False, **(current or {})}
    result.pop("token", None)
    keys = [k for k in ("alias", "hide_name") if k in raw and (only is None or k in only)]
    for key in keys:
        if key == "alias":
            alias = raw.get("alias")
            result["alias"] = (str(alias).strip()[:120] or None) if alias is not None else None
        elif key == "hide_name":
            result["hide_name"] = bool(raw.get("hide_name", False))
    return result


MAX_TAGS, TAG_LENGTH = 20, 40


def clean_tags(raw: Any) -> list[str]:
    """The DM's tags: trimmed, at most MAX_TAGS, each once (case doesn't count)."""
    if not isinstance(raw, list):
        raise BadRequest("tags must be a list")
    result: list[str] = []
    for item in raw:
        tag = " ".join(str(item or "").split())[:TAG_LENGTH]
        if tag and tag.lower() not in {t.lower() for t in result}:
            result.append(tag)
    if len(result) > MAX_TAGS:
        raise BadRequest(f"At most {MAX_TAGS} tags")
    return result


def public_value(attr: AttributeDef, value: Any) -> Any:
    """Value as sent to a client allowed to see it (adds signed URLs for images)."""
    if attr.type == "image" and isinstance(value, dict) and value.get("file_id"):
        return {**value, "url": signed_file_url(value["file_id"])}
    if attr.type == "image" and isinstance(value, list):
        return [{**v, "url": signed_file_url(v["file_id"])} for v in value if isinstance(v, dict) and v.get("file_id")]
    if attr.type == "pages" and isinstance(value, list):  # a document's picture pages
        return [{**p, "image": {**p["image"], "url": signed_file_url(p["image"]["file_id"])}}
                if isinstance(p, dict) and (p.get("image") or {}).get("file_id") else p for p in value]
    return value


def serialize(ruleset: Ruleset, viewer: Viewer, resource: Resource, group_ids: list[int] | None = None,
              calculated: dict | None = None) -> dict:
    """`calculated`: its calculated variables' values (services/calculated.py), shown like the others, never editable."""
    type_def = ruleset.def_for(resource)
    controllers = controller_ids(ruleset, resource, viewer)
    values = with_stand_in(ruleset, resource, {**(resource.attributes or {}), **(calculated or {})})
    attributes = {}
    editable = []
    writer = writes_document(viewer, resource, controllers)
    for attr in type_def.attributes:
        if rule_allows(viewer, attr.view, controllers) or writer:
            attributes[attr.key] = public_value(attr, values.get(attr.key))
        if attr.type != "calculated" and (rule_allows(viewer, attr.edit, controllers, edit=True) or writer):
            editable.append(attr.key)
    name = shown_name(viewer, resource, controllers)
    if "name" in attributes:
        attributes["name"] = name
    data = {
        "id": resource.id,
        "kind": resource.kind,
        "type": resource.type,
        "name": name,
        "attributes": attributes,
        "editable": editable,
        "folder_id": resource.folder_id,
        "tags": list(resource.tags or []),
        **({"active": resource.active is not False, "archetypes": list(resource.archetypes or [])} if resource.kind == "character" else {}),
        # Plan 100: its build, for who builds it (the DM; its players when the template says so)
        **({"build": {**stored_build(resource), **({} if viewer.is_admin else {"baked": {}})}}
           if builds(ruleset, viewer, resource, controllers) else {}),
        "created_at": resource.created_at.isoformat() if resource.created_at else None,
        "updated_at": resource.updated_at.isoformat() if resource.updated_at else None,
    }
    if viewer.is_admin or viewer.member_id in controllers:
        data["presentation"] = presentation(resource)
    if resource.kind == "character":
        data["height"] = height_of(resource)  # plan 116
        if sees_pictures(ruleset, viewer, resource, controllers):
            data["pictures"] = public_pictures(ruleset, resource)
    if writer:
        data["deletable"] = True
    if (resource.kind == "character" or writer) and not viewer.is_admin and viewer.member_id in controllers:
        # Its players may share it with all players or some of them (the DM's other choices stay as they are; plan 88:
        # a player's own document too)
        own = resource.visibility or {}
        players = _players_group(resource)
        data["sharing"] = {"groups": [g for g in own.get("groups", []) if g == players], "members": own.get("members", [])}
    if viewer.is_admin:
        data["visibility"] = resource.visibility or {"groups": [], "members": []}
        folder = resource.folder if resource.folder_id else None
        # Its folder decides who sees it (the folder's name and visibility), when the folder overrides
        data["folder_visibility"] = folder.visibility if folder is not None else None
        data["shared"] = is_shared(effective_visibility(resource))
        if not type_def.controllers_attr():
            data["owners"] = sorted(int(v) for v in resource.owners or [])
        if resource.kind == "character":
            data["editors"] = editors_of(resource)
        data["instanceable"] = bool(resource.instanceable)
        if group_ids is not None:
            data["group_ids"] = group_ids
    return data


def _players_group(resource: Resource) -> int | None:
    from sqlalchemy.orm import object_session

    from models import Group

    db = object_session(resource)
    return db.scalar(select(Group.id).where(Group.saga_id == resource.saga_id, Group.key == "players")) if db else None


def serialize_for(db: Session, viewer: Viewer, resource: Resource) -> dict:
    """serialize, with the character's groups for admins; a document's subject (plan 88)."""
    from services.characters import resource_group_ids

    from services.calculated import resource_values

    groups = resource_group_ids(db, resource.id) if viewer.is_admin and resource.kind == "character" else None
    ruleset = ruleset_for(db, resource.saga_id)
    data = serialize(ruleset, viewer, resource, groups, resource_values(db, ruleset, resource))
    if resource.kind == "document":
        with_subjects(db, viewer, ruleset, [data])
    return data


def with_subjects(db: Session, viewer: Viewer, ruleset: Ruleset, documents: list[dict]) -> None:
    """Plan 88: each serialized document's main subject (`subject_id`; `subject`: its kind, name and icon as its reader
    sees them), when its reader sees the subject (else null)."""
    from services.relationships import subject_of

    if not documents:
        return
    saga_id = db.get(Resource, documents[0]["id"]).saga_id
    subjects = subject_of(db, saga_id, [d["id"] for d in documents])
    found = {r.id: r for r in db.scalars(select(Resource).where(Resource.id.in_(set(subjects.values())))).all()} if subjects else {}
    from services.locations import resource_icon

    for data in documents:
        subject = found.get(subjects.get(data["id"], -1))
        seen = subject is not None and can_see_resource(viewer, ruleset, subject)
        data["subject_id"] = subject.id if seen else None
        icon = resource_icon(ruleset, viewer, subject) if seen else None
        data["subject"] = {"id": subject.id, "kind": subject.kind, "type": subject.type,
                           "name": shown_name(viewer, subject, controller_ids(ruleset, subject, viewer)),
                           "icon": icon["url"] if icon else None, "face": icon["face"] if icon else None,
                           "fill": icon["fill"] if icon else None} if seen else None


def _validate_refs(db: Session, saga_id: int, attr: AttributeDef, value: Any) -> None:
    if value is None:
        return
    if attr.type == "date":
        from services.calendars import check_date

        check_date(db, saga_id, value, attr.name)
    if attr.type == "member_ref":
        ids = value if isinstance(value, list) else [value]
        found = set(db.scalars(select(SagaMember.id).where(SagaMember.saga_id == saga_id, SagaMember.id.in_(ids))).all())
        if found != set(ids):
            raise BadRequest(f"{attr.name}: unknown member")
    if attr.type == "pages":
        from services.uploads import get_limits

        pictures = [p["image"] for p in value if p.get("image")]
        limit = get_limits(db)["categories"]["document"]["max_count"]
        if len(pictures) > limit:
            raise BadRequest(f"{attr.name}: at most {limit} picture pages")
        ids = {p["file_id"] for p in pictures}
        if ids and set(db.scalars(select(StoredFile.id).where(StoredFile.saga_id == saga_id, StoredFile.id.in_(ids))).all()) != ids:
            raise BadRequest(f"{attr.name}: unknown file")
    if attr.type == "image":
        pictures = value if isinstance(value, list) else [value]
        if attr.many:
            from services.uploads import get_limits

            limit = get_limits(db)["categories"][attr.category or "character"]["max_count"]
            if len(pictures) > limit:
                raise BadRequest(f"{attr.name}: at most {limit} pictures")
        ids = {p["file_id"] for p in pictures}
        sizes = {row.id: (row.width, row.height) for row in db.execute(
            select(StoredFile.id, StoredFile.width, StoredFile.height).where(StoredFile.saga_id == saga_id, StoredFile.id.in_(ids)))}
        if set(sizes) != ids:
            raise BadRequest(f"{attr.name}: unknown file")
        for picture in pictures:  # plan 116: each keeps its proportions (the Stage lays standees out without the file)
            width, height = sizes[picture["file_id"]]
            if width and height:
                picture["ratio"] = round(width / height, 4)
    refs: list[int] = []
    kind = None
    if attr.type == "resource_ref":
        refs, kind = (value if isinstance(value, list) else [value]), attr.ref_kind
    elif attr.type == "list" and (attr.of or {}).get("type") == "resource_ref":
        refs, kind = list(value), attr.of.get("kind")
    if refs:
        query = select(Resource.id).where(Resource.saga_id == saga_id, Resource.id.in_(refs))
        if kind:
            query = query.where(Resource.kind == kind)
        if set(db.scalars(query).all()) != set(refs):
            raise BadRequest(f"{attr.name}: unknown resource")


def _apply(db: Session, saga_id: int, type_attrs: list[AttributeDef], current: dict, changes: dict) -> dict:
    by_key = {a.key: a for a in type_attrs}
    result = dict(current)
    for key, raw in changes.items():
        attr = by_key.get(key)
        if attr is None:
            raise BadRequest(f"Unknown attribute '{key}'")
        if attr.type == "calculated":
            continue  # worked out, never typed (a form sending every value back)
        try:
            value = validate_block(attr, raw, attr.name)
        except AttributeValueError as exc:
            raise BadRequest(str(exc)) from None
        _validate_refs(db, saga_id, attr, value)
        result[key] = value
    for attr in type_attrs:
        if attr.required and not result.get(attr.key):
            raise BadRequest(f"{attr.name} is required")
    return result


def _check_parent(db: Session, ruleset: Ruleset, resource: Resource) -> None:
    """A resource can't be inside itself (a Location part of its own sub-location)."""
    attr = ruleset.type_def(resource.kind, resource.type).parent_attr()
    if attr is None:
        return
    seen = {resource.id}
    parent_id = (resource.attributes or {}).get(attr.key)
    while parent_id is not None:
        if parent_id in seen:
            raise BadRequest(f"{attr.name}: a {resource.kind} can't be inside itself")
        seen.add(parent_id)
        parent = db.get(Resource, parent_id)
        if parent is None or parent.saga_id != resource.saga_id or parent.kind != resource.kind:
            raise BadRequest(f"{attr.name}: unknown {resource.kind}")
        parent_id = (parent.attributes or {}).get(attr.key)


def _get(db: Session, saga_id: int, resource_id: int) -> Resource:
    resource = db.get(Resource, resource_id)
    if resource is None or resource.saga_id != saga_id:
        raise NotFound("Resource not found")
    return resource


def list_resources(db: Session, member: SagaMember, kind: str | None = None) -> list[dict]:
    ruleset = ruleset_for(db, member.saga_id)
    viewer = viewer_for(db, member)
    if kind in (None, "character"):
        from services.characters import ensure_template

        ensure_template(db, get_saga(db, member.saga_id))
    query = select(Resource).where(Resource.saga_id == member.saga_id).order_by(Resource.name)
    if kind:
        query = query.where(Resource.kind == kind)
    groups: dict[int, list[int]] = {}
    if viewer.is_admin:
        from models import CharacterGroup, CharacterGroupMember

        rows = db.execute(select(CharacterGroupMember.resource_id, CharacterGroupMember.group_id)
                          .join(CharacterGroup, CharacterGroup.id == CharacterGroupMember.group_id)
                          .where(CharacterGroup.saga_id == member.saga_id)).all()
        for rid, gid in rows:
            groups.setdefault(rid, []).append(gid)
    visible = [r for r in db.scalars(query).all() if can_see_resource(viewer, ruleset, r)]
    from services.calculated import Lookup, resource_values

    lookup = Lookup(db, ruleset, member.saga_id)  # what calculated values read: loaded once for the list
    lookup.preload(visible)
    result = [serialize(ruleset, viewer, r, sorted(groups.get(r.id, [])) if viewer.is_admin and r.kind == "character" else None,
                        resource_values(db, ruleset, r, lookup=lookup))
              for r in visible]
    with_subjects(db, viewer, ruleset, [d for d in result if d["kind"] == "document"])
    if not viewer.is_admin:
        # A parent they can't see: for them the resource is at the top level (they don't learn the parent exists).
        # Parents are of the same kind, so they'd be in this list.
        shown = {r.id for r in visible}
        for item, resource in zip(result, visible):
            attr = ruleset.type_def(resource.kind, resource.type).parent_attr()
            if attr is not None and item["attributes"].get(attr.key) not in shown:
                item["attributes"][attr.key] = None
    return result


def get_resource(db: Session, member: SagaMember, resource_id: int) -> dict:
    ruleset = ruleset_for(db, member.saga_id)
    viewer = viewer_for(db, member)
    resource = _get(db, member.saga_id, resource_id)
    if not can_see_resource(viewer, ruleset, resource):
        raise NotFound("Resource not found")
    data = serialize_for(db, viewer, resource)
    attr = ruleset.type_def(resource.kind, resource.type).parent_attr()
    parent_id = data["attributes"].get(attr.key) if attr is not None else None
    if parent_id is not None and not viewer.is_admin:
        parent = db.get(Resource, parent_id)
        if parent is None or not can_see_resource(viewer, ruleset, parent):
            data["attributes"][attr.key] = None
    return data


def _archetypes(ruleset: Ruleset, kind: str, raw: list | None) -> list[dict]:
    """A character's archetypes, checked (other kinds have none)."""
    if raw is None:
        return []
    if kind != "character":
        raise BadRequest("Only characters have archetypes")
    from domain.archetypes import ArchetypeError, clean

    try:
        return clean(ruleset.archetypes, raw)
    except ArchetypeError as exc:
        raise BadRequest(str(exc)) from None


def _state(ruleset: Ruleset, resource: Resource, before: list[dict], values: dict):
    """For domain/build.evaluate: a character's values and its variables' types once it has these archetypes."""
    from domain.archetypes import apply_levels, variables_for

    base = ruleset.type_def(resource.kind, resource.type)

    def state(archetypes: list[dict]) -> tuple[dict, dict[str, str]]:
        attrs = [*base.attributes, *variables_for(ruleset.archetypes, archetypes)]
        return apply_levels(ruleset.archetypes, before, archetypes, values), {a.key: a.type for a in attrs}

    return state


def variable_names(ruleset: Ruleset) -> dict[str, str]:
    """Characters' variables' names by key (a build's issues name them)."""
    out = {a.key: a.name for (k, _), d in ruleset.types.items() if k == "character" for a in d.attributes}
    out.update({v.key: v.name for a in ruleset.archetypes.values() for v in a.variables})
    return out


def evaluate_build(ruleset: Ruleset, resource: Resource, build: dict):
    """A character's build worked out against its values as they are (domain/build.evaluate)."""
    from domain import build as rules

    # Worked out from the values without what the build added before (an archetype's level may set a value its bonus
    # had raised): then the bonuses whole, and counters' current values moved as much as their maximums
    original = dict(resource.attributes or {})
    plain = rules.unbake(original, (resource.build or {}).get("baked"))
    result = rules.evaluate(ruleset.archetypes, ruleset.creation_for(resource.type), {**build, "baked": {}},
                            _state(ruleset, resource, list(resource.archetypes or []), plain), variable_names(ruleset))
    result.values = rules.settle(original, result.values)
    return result


def stored_build(resource: Resource) -> dict:
    """A character's build as kept; one that only has archetypes (given before builds): those, by hand."""
    if resource.build:
        return resource.build
    return {"picks": {}, "scores": None, "manual": [dict(p) for p in resource.archetypes or []], "baked": {}}


def _set_build(ruleset: Ruleset, resource: Resource, raw_build: Any, raw_archetypes: list | None, strict: bool,
               done: bool = False) -> None:
    """Plan 100: a character's build (its picks, scores and archetypes by hand) or, as before, its archetypes given
    by hand: what it works out to becomes its archetypes; variables they give get their level's values and its
    bonuses move into its values. `strict` (a player's change): refused when something isn't allowed, or isn't
    what the DM's token opened (plan 105). `done`: the building session ends (a player's: once nothing is wrong or
    left to choose) and its choices are locked."""
    from domain import build as rules

    if resource.kind != "character":
        raise BadRequest("Only characters are built")
    stored = stored_build(resource)
    try:
        if raw_build is not None:
            # (archetypes by hand are the DM's: a player's build keeps the ones it has)
            build = rules.clean_build({**raw_build, "manual": stored.get("manual") or []} if strict and isinstance(raw_build, dict) else raw_build,
                                      stored.get("baked"), stored, trusted=not strict)
        else:
            # Its archetypes given whole: they are what it has. Choices it made stay where their pick is still
            # listed; by hand goes what those (and what comes with them) don't already give
            listed = {p["key"]: p["level"] for p in _archetypes(ruleset, resource.kind, raw_archetypes)}
            picks = {path: kept for path, chosen in (stored.get("picks") or {}).items()
                     if (kept := [p for p in chosen if p.get("key") in listed])}
            chosen_build = rules.clean_build({"picks": picks, "scores": stored.get("scores"), "theme": stored.get("theme")},
                                             stored.get("baked"), stored)
            given = {a["key"]: a["level"] for a in evaluate_build(ruleset, resource, chosen_build).archetypes} if picks else {}
            build = {**chosen_build, "manual": [{"key": key, "level": level - given.get(key, 0)}
                                                for key, level in listed.items() if level > given.get(key, 0)]}
    except rules.BuildError as exc:
        raise BadRequest(str(exc)) from None
    if strict:
        if build.get("open") == "level":
            build["scores"] = stored.get("scores")  # a level-up adds choices: its scores stay as generated
        problem = rules.session_problem(ruleset.creation_for(resource.type), build)
        if problem:
            raise Forbidden(problem)
        # Scores typed in are the DM's to give where the template has another way of generating them: a player
        # keeps the ones it has, and can't type their own (the only way there is: anyone types them)
        scores = build.get("scores") or {}
        kinds = {m["key"]: m["kind"] for m in (ruleset.creation_for(resource.type).get("scores") or {}).get("methods", [])}
        if kinds.get(scores.get("method")) == "manual" and set(kinds.values()) != {"manual"} and scores != (stored.get("scores") or {}):
            raise Forbidden("Scores typed in are the DM's to set: pick another way to generate them")
    result = evaluate_build(ruleset, resource, build)
    errors = [i["text"] for i in result.issues if i["level"] == "error"]
    unknown = next((i["text"] for i in result.issues if i["path"] == "manual"), None)
    if unknown or (strict and errors):
        raise BadRequest(unknown or errors[0])
    if (result.scores or {}).get("placed") and build.get("scores"):
        build["scores"] = {**build["scores"], "values": result.scores["placed"]}  # rolled in order: as they fell
    if done:
        left = [i["text"] for i in result.issues if i["level"] == "todo"]
        if strict and left:
            raise BadRequest(f"Still to choose: {left[0]}")
        build.pop("open", None)
        build.pop("floor", None)
    if len(result.archetypes) > MAX_PER_CHARACTER:
        raise BadRequest(f"At most {MAX_PER_CHARACTER} archetypes on a character")
    resource.archetypes = result.archetypes or None
    resource.attributes = result.values
    build["baked"] = result.baked
    resource.build = None if rules.is_empty(build) else build


def rebake(ruleset: Ruleset, resource: Resource) -> None:
    """A character's bonuses again, after its values changed (Hit Points follow Constitution)."""
    from domain import build as rules

    if resource.kind != "character" or not (resource.build or resource.archetypes):
        return
    levels = {p["key"]: p["level"] for p in resource.archetypes or [] if p.get("key") in ruleset.archetypes}
    stored = resource.build or {}
    types = {a.key: a.type for a in ruleset.def_for(resource).attributes}
    original = dict(resource.attributes or {})
    values, baked = rules.bake(ruleset.archetypes, levels, rules.score_amounts(ruleset.creation_for(resource.type), stored.get("scores")),
                               rules.unbake(original, stored.get("baked")), types, None)
    if baked != (stored.get("baked") or {}):
        resource.attributes = rules.settle(original, values)
        build = {"picks": {}, "scores": None, "manual": [], **stored, "baked": baked}
        resource.build = None if rules.is_empty(build) else build


def check_build(db: Session, member: SagaMember, resource_id: int | None, raw: Any, type_key: str | None = None,
                fill: Any = None) -> dict:
    """A build worked out, nothing saved: its archetypes, issues, open choices and what its values would be (the
    numbers and counters that change). `resource_id` None: a character still to make, of `type_key`. `fill` (a
    theme's key, plan 109): first, everything of that theme's plan the rules allow is taken."""
    from domain import build as rules

    ruleset = ruleset_for(db, member.saga_id)
    viewer = viewer_for(db, member)
    if resource_id is None:
        require_admin(member)
        if not isinstance(type_key, str) or ("character", type_key) not in ruleset.types:
            raise BadRequest("Pick one of the character types")
        type_def = ruleset.type_def("character", type_key)
        resource = Resource(saga_id=member.saga_id, kind="character", type=type_key,
                            attributes={a.key: default_value(a) for a in type_def.attributes})
    else:
        resource = _get(db, member.saga_id, resource_id)
        controllers = controller_ids(ruleset, resource, viewer)
        if resource.kind != "character" or not can_see_resource(viewer, ruleset, resource):
            raise NotFound("Resource not found")
        if not builds(ruleset, viewer, resource, controllers):
            raise Forbidden("You can't build this character")
    stored = stored_build(resource)
    if raw is not None and not viewer.is_admin and isinstance(raw, dict):
        raw = {**raw, "manual": stored.get("manual") or []}
    try:
        build = rules.clean_build(raw if raw is not None else stored, stored.get("baked"), stored, trusted=viewer.is_admin)
    except rules.BuildError as exc:
        raise BadRequest(str(exc)) from None
    if fill is not None:
        from domain import guidance

        theme = next((t for t in ruleset.guidance["themes"] if t["key"] == fill), None)
        if theme is None:
            raise BadRequest("Pick one of the template's themes")
        top = build.get("allowed") if build.get("allowed") is not None or viewer.is_admin else rules.total_level(ruleset.creation_for(resource.type), build)
        build = guidance.take_plan(ruleset.creation_for(resource.type), {**build, "theme": theme["key"]}, theme,
                                   lambda b: evaluate_build(ruleset, resource, b), top)
    result = evaluate_build(ruleset, resource, build)
    before = resource.attributes or {}
    names = variable_names(ruleset)
    # (only the variables this member sees)
    seen = {a.key for a in ruleset.def_for(Resource(kind="character", type=resource.type, archetypes=result.archetypes)).attributes
            if viewer.is_admin or rule_allows(viewer, a.view, controller_ids(ruleset, resource, viewer))}
    changes = [{"key": k, "name": names.get(k, k), "from": before.get(k), "to": v} for k, v in result.values.items()
               if k in seen and v != before.get(k) and isinstance(v, (int, float, dict)) and not isinstance(v, bool)]
    # Plan 105: its level, the one its players may build to, and why this build isn't theirs to save (None: it is)
    session = {"open": build.get("open"), "allowed": build.get("allowed"), "level": rules.total_level(ruleset.creation_for(resource.type), build),
               "problem": None if viewer.is_admin else rules.session_problem(ruleset.creation_for(resource.type), build)}
    return {**result.to_dict(), "build": {**build, "baked": result.baked if viewer.is_admin else {}}, "changes": changes,
            "session": session}


def create_resource(db: Session, member: SagaMember, kind: str, type_key: str | None, attributes: dict,
                    visibility: dict | None, shown: dict | None = None,
                    instanceable: bool | None = None, group_ids: list[int] | None = None,
                    tags: list[str] | None = None, folder_id: int | None = None, owners: list[int] | None = None,
                    editors: dict | None = None, active: bool | None = None, archetypes: list | None = None,
                    subject_id: Any = UNCHANGED, build: Any = None, granted: bool = False,
                    commit: bool = True) -> Resource:
    """`granted`: a player's own new character, made with a character token (services/tokens.py).
    A new resource of a type (a character's type also says whether it's a player character and whether new ones
    are instanceable: plan 40, the types took over the categories). Plan 88: players write documents too: theirs (its
    owner), seen by them and the DM until they share it; a document's main subject."""
    player_document = kind == "document" and member.role == "player"
    if player_document:
        visibility, shown, tags, folder_id, owners, editors = {"groups": [], "members": [], "owner": True}, None, None, None, None, None
    elif not granted:
        require_admin(member)
    ruleset = ruleset_for(db, member.saga_id)
    if (archetypes or build) and kind != "character":
        raise BadRequest("Only characters have archetypes")
    try:
        type_def = ruleset.type_def(kind, type_key or "")
    except AttributeValueError as exc:
        raise BadRequest(str(exc)) from None
    base = {a.key: default_value(a) for a in type_def.attributes if not a.archetype}
    draft = Resource(saga_id=member.saga_id, kind=kind, type=type_key, attributes=base)
    if archetypes or build:  # its archetypes (given, or its build's): their variables at their levels, its bonuses
        # The values given are what it has before its build: its bonuses go over them
        own = {a.key for a in type_def.attributes if not a.archetype}
        attributes = dict(attributes or {})
        draft.attributes = _apply(db, member.saga_id, type_def.attributes, base,
                                  {key: attributes.pop(key) for key in list(attributes) if key in own})
        _set_build(ruleset, draft, build, archetypes, strict=False)
        type_def = ruleset.def_for(draft)
        base = dict(draft.attributes)
    date_attr = type_def.date_attr() if kind == "event" else None
    if date_attr is not None and (attributes or {}).get(date_attr.key) is None:
        from services.events import default_date

        attributes = {**(attributes or {}), date_attr.key: default_date(db, member.saga_id)}  # today in the story
    values = _apply(db, member.saga_id, type_def.attributes, base, attributes or {})
    if kind == "event":
        check_event_span(type_def, values)
    resource = Resource(
        saga_id=member.saga_id, kind=kind, type=type_key, name=str(values.get("name") or "")[:200],
        attributes=values, visibility=check_visibility(db, member.saga_id, visibility, owner=True),
        presentation=_with_height(kind, clean_presentation(shown), shown, None) if shown is not None else None,
        active=True if active is None else bool(active),
        archetypes=draft.archetypes, build=draft.build,
        tags=clean_tags(tags) if tags is not None else None,
        folder_id=folder_for(db, member.saga_id, kind, folder_id),
        created_by_member_id=member.id,
    )
    _set_owners_editors(db, member, resource, owners, editors)
    if player_document:
        resource.owners = [member.id]
    if kind == "character":
        # Player characters are never instanceable; others follow their type unless told
        resource.instanceable = False if type_def.player else (
            type_def.instanceable if instanceable is None else bool(instanceable))
        if isinstance(shown, dict) and shown.get("pictures") is not None:
            set_pictures(db, ruleset, resource, shown["pictures"])
    rebake(ruleset, resource)
    db.add(resource)
    db.flush()
    _check_parent(db, ruleset, resource)
    if kind == "document":
        _document_links(db, member, viewer_for(db, member), ruleset, resource, subject_id)
    if kind == "character":
        from services.characters import active_party_ids, set_resource_groups

        if group_ids is None and type_def.player:
            group_ids = active_party_ids(db, member.saga_id)  # new player characters join the active parties
        if group_ids:
            set_resource_groups(db, member.saga_id, resource, group_ids)
    if commit:
        db.commit()
    return resource


def _document_links(db: Session, member: SagaMember, viewer: Viewer, ruleset: Ruleset, resource: Resource, subject_id: Any) -> None:
    """Plan 88: a document's main subject (when given: one its writer sees) and its citations, as their system
    relationships."""
    from services.relationships import set_subject, sync_citations

    if subject_id is not UNCHANGED:
        if subject_id is not None:
            subject = db.get(Resource, subject_id) if isinstance(subject_id, int) and not isinstance(subject_id, bool) else None
            if subject is None or subject.saga_id != member.saga_id or not can_see_resource(viewer, ruleset, subject):
                raise NotFound("Subject not found")
        set_subject(db, resource, subject_id, member.id)
    pages = next((a for a in ruleset.def_for(resource).attributes if a.type == "pages"), None)
    sync_citations(db, resource, (resource.attributes or {}).get(pages.key) if pages else None, member.id)


def _set_owners_editors(db: Session, member: SagaMember, resource: Resource, owners: list[int] | None,
                        editors: dict | None) -> None:
    """The DM's Owner field (kinds without Players in control) and a character's who can edit."""
    from services.access import _member_ids_in_saga

    if owners is not None:
        if resource.kind == "character":
            raise BadRequest("A character's owners are its players in control")
        if not isinstance(owners, list) or any(isinstance(v, bool) or not isinstance(v, int) for v in owners):
            raise BadRequest("owners: a list of member ids")
        resource.owners = _member_ids_in_saga(db, member.saga_id, owners)[:20] or None
    if editors is not None:
        if resource.kind != "character":
            raise BadRequest("Only characters have a who can edit")
        resource.editors = check_visibility(db, member.saga_id, editors, owner=True)


def _share(db: Session, resource: Resource, raw: dict) -> dict:
    """A player sharing their character: with all players and/or some players. The DM's other choices (custom
    groups, Owner) stay as they are."""
    players = _players_group(resource)
    wanted = check_visibility(db, resource.saga_id, raw)
    if set(wanted["groups"]) - {players}:
        raise Forbidden("You can share it with all players or some of them")
    people = {m.id for m in db.scalars(select(SagaMember).where(SagaMember.saga_id == resource.saga_id,
                                                                SagaMember.role == "player")).all()}
    if set(wanted["members"]) - people:
        raise Forbidden("You can share it with players only")
    own = resource.visibility or {}
    kept = [g for g in own.get("groups", []) if g != players]
    out = {"groups": sorted(set(kept) | set(wanted["groups"])), "members": wanted["members"]}
    if own.get("owner"):
        out["owner"] = True
    return out


def use_item(db: Session, member: SagaMember, resource_id: int, item_id: int, key: str | None = None) -> Resource:
    """Command: use an item from a character's inventory: one less on its counter (a potion's uses, a wand's
    charges). For the DM and whoever may change that character's inventory."""
    ruleset = ruleset_for(db, member.saga_id)
    viewer = viewer_for(db, member)
    owner = _get(db, member.saga_id, resource_id)
    if not can_see_resource(viewer, ruleset, owner):
        raise NotFound("Resource not found")
    type_def = ruleset.def_for(owner)
    controllers = controller_ids(ruleset, owner, viewer)
    lists = [a for a in type_def.attributes if a.type == "list" and (a.of or {}).get("kind") == "item"]
    holding = [a for a in lists if item_id in ((owner.attributes or {}).get(a.key) or [])]
    if not holding:
        raise BadRequest("That item isn't in this inventory")
    if not any(rule_allows(viewer, a.edit, controllers, edit=True) for a in holding):
        raise Forbidden("You can't use items from this inventory")
    item = _get(db, member.saga_id, item_id)
    item_def = ruleset.def_for(item)
    counters = [a for a in item_def.attributes if a.type == "counter" and (key is None or a.key == key)]
    if not counters:
        raise BadRequest("This item can't be used up")
    attr = counters[0]
    value = dict((item.attributes or {}).get(attr.key) or {"current": 0, "max": 0})
    if value.get("current", 0) <= 0:
        raise BadRequest(f"No {attr.name.lower()} left")
    value["current"] = value["current"] - 1
    item.attributes = {**(item.attributes or {}), attr.key: value}
    db.commit()
    return item


def check_event_span(type_def, values: dict) -> None:
    """An event with an end date (a period on the timeline) can't end before it starts."""
    start_attr, end_attr = type_def.date_attr(), type_def.end_attr()
    start = values.get(start_attr.key) if start_attr else None
    end = values.get(end_attr.key) if end_attr else None
    if start is not None and end is not None and end < start:
        raise BadRequest(f"{end_attr.name} can't be before {start_attr.name}")


def update_resource(db: Session, member: SagaMember, resource_id: int, attributes: dict | None,
                    visibility: dict | None, shown: dict | None = None, new_type: str | None = None,
                    instanceable: bool | None = None, group_ids: list[int] | None = None,
                    tags: list[str] | None = None, folder_id: int | None = None, owners: list[int] | None = None,
                    editors: dict | None = None, active: bool | None = None, archetypes: list | None = None,
                    subject_id: Any = UNCHANGED, build: Any = None, done: bool = False) -> Resource:
    """folder_id: None leaves the folder as it is; 0 takes the resource out of its folder. Plan 88: a document's main
    subject (its writers'); its owners (players) write it whatever the template's rules. A character's archetypes
    (the DM's) come first: their variables can be set in the same change. `new_type`: a character moved to another
    type (the DM; values of variables the new type lacks stay, unseen, as when a variable is deleted).
    A character's players in control (who can edit it) may also change how its name and token show (hide_name,
    token) and share it with all players or some of them; everything else here is the DM's."""
    ruleset = ruleset_for(db, member.saga_id)
    viewer = viewer_for(db, member)
    resource = _get(db, member.saga_id, resource_id)
    if not can_see_resource(viewer, ruleset, resource):
        raise NotFound("Resource not found")
    if new_type is not None and new_type != resource.type:
        require_admin(member)
        if resource.kind != "character" or ("character", new_type) not in ruleset.types:
            raise BadRequest("Pick one of the character types")
        resource.type = new_type
    controllers = controller_ids(ruleset, resource, viewer)
    writer = writes_document(viewer, resource, controllers)
    attributes = dict(attributes or {})
    changed = bool(attributes)

    def change(values: dict) -> None:
        type_def = ruleset.def_for(resource)
        for key in values:
            attr = next((a for a in type_def.attributes if a.key == key), None)
            if attr is not None and not rule_allows(viewer, attr.edit, controllers, edit=True) and not writer:
                raise Forbidden(f"You can't change {attr.name}")
        resource.attributes = _apply(db, member.saga_id, type_def.attributes, resource.attributes or {}, values)

    typed: dict = {}
    if (build is not None or archetypes is not None) and attributes:
        # Values sent along with a build are the ones it had: they go in first, and the build's bonuses over them
        known = {a.key for a in ruleset.def_for(resource).attributes}
        first = {key: attributes.pop(key) for key in list(attributes) if key in known}
        was = dict(resource.attributes or {})
        change(first)
        typed = {key: first[key] for key in first if (resource.attributes or {}).get(key) != was.get(key)}
    if build is not None:
        # Plan 100: its build: the DM's, and its players' when the template says so (theirs must be allowed)
        if not builds(ruleset, viewer, resource, controllers):
            raise Forbidden("You can't build this character")
        _set_build(ruleset, resource, build, None, strict=not viewer.is_admin, done=done)
    elif archetypes is not None:
        require_admin(member)
        # Variables it gains get their level's value; ones whose value changes between its old and new level, the new
        _set_build(ruleset, resource, None, archetypes, strict=False)
    # A value typed in the same change stays as typed where a level of an archetype would set it (not where the
    # build adds to it: its bonus goes over what was typed)
    again = {key: value for key, value in typed.items() if key not in ((resource.build or {}).get("baked") or {})}
    if again:
        change(again)
    if subject_id is not UNCHANGED:
        if resource.kind != "document":
            raise BadRequest("Only documents have a subject")
        if not viewer.is_admin and not writer:
            raise Forbidden("You can't change this document's subject")
    if owners is not None or editors is not None:
        require_admin(member)
        _set_owners_editors(db, member, resource, owners, editors)
    change(attributes)
    type_def = ruleset.def_for(resource)
    resource.name = str(resource.attributes.get("name") or "")[:200]
    if changed:
        rebake(ruleset, resource)
    _check_parent(db, ruleset, resource)
    if resource.kind == "event":
        from services.relationships import sync_event_date

        check_event_span(type_def, resource.attributes)
        sync_event_date(db, resource)  # relationships started at it start then
    if resource.kind == "document":
        _document_links(db, member, viewer, ruleset, resource, subject_id)
    if tags is not None:
        require_admin(member)
        resource.tags = clean_tags(tags)
    if folder_id is not None:
        require_admin(member)
        resource.folder_id = folder_for(db, member.saga_id, resource.kind, folder_id)
    controls = (resource.kind == "character" and viewer.member_id in controllers and viewer.role == "player") or writer
    if visibility is not None and not viewer.is_admin and controls:
        resource.visibility = _share(db, resource, visibility)
    elif visibility is not None:
        require_admin(member)
        resource.visibility = check_visibility(db, member.saga_id, visibility, owner=True)
    if shown is not None:
        if not viewer.is_admin and not controls:
            require_admin(member)
        resource.presentation = _with_height(
            resource.kind, clean_presentation(shown, presentation(resource), None if viewer.is_admin else ("hide_name",)),
            shown, resource.presentation)
        if resource.kind == "character" and shown.get("pictures") is not None:
            set_pictures(db, ruleset, resource, shown["pictures"])
    if active is not None:
        require_admin(member)
        if resource.kind != "character":
            raise BadRequest("Only characters can be inactive")
        resource.active = bool(active)
    if resource.kind == "character" and (new_type is not None or instanceable is not None or group_ids is not None):
        require_admin(member)
        from services.characters import set_resource_groups

        if instanceable is not None:
            resource.instanceable = bool(instanceable)
        if group_ids is not None:
            set_resource_groups(db, member.saga_id, resource, group_ids)
        if ruleset.type_def("character", resource.type).player:
            resource.instanceable = False  # player characters are never copies
    db.commit()
    return resource


def change_counter(db: Session, member: SagaMember, resource_id: int, key: str, delta: float | None,
                   current: float | None) -> Resource:
    """Quick command: add delta to a counter's current value (or set it), e.g. HP -7."""
    resource = _get(db, member.saga_id, resource_id)
    value = dict((resource.attributes or {}).get(key) or {})
    if "current" not in value:
        raise BadRequest(f"'{key}' is not a counter")
    if current is not None:
        value["current"] = current
    elif delta is not None:
        value["current"] = value["current"] + delta
    else:
        raise BadRequest("Give a delta or a current value")
    return update_resource(db, member, resource_id, {key: value}, None)


def delete_resource(db: Session, member: SagaMember, resource_id: int) -> None:
    """The DM's; plan 88: a player deletes their own documents."""
    from services.relationships import before_resource_delete

    resource = _get(db, member.saga_id, resource_id)
    if not member.role == "admin":
        ruleset = ruleset_for(db, member.saga_id)
        viewer = viewer_for(db, member)
        if not (can_see_resource(viewer, ruleset, resource) and writes_document(viewer, resource, controller_ids(ruleset, resource, viewer))):
            require_admin(member)
    before_resource_delete(db, resource)
    if resource.kind == "location":
        from services.locations import drop_token_pictures

        drop_token_pictures(db, resource)  # its custom tokens' temporary pictures
    db.delete(resource)
    db.commit()


# ---------------------------------------------------------------------------
# Files
# ---------------------------------------------------------------------------


def get_file(db: Session, file_id: int) -> StoredFile:
    file = db.get(StoredFile, file_id)
    if file is None:
        raise NotFound("File not found")
    return file
