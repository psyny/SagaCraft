"""SQLAlchemy tables. Importing this package registers all of them on Base.metadata."""
from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------------------
# Accounts and system administration
# ---------------------------------------------------------------------------


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Lowercase (logins aren't case sensitive). An account has no name of its own: each Saga membership has one (plan 42)
    login: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    # When it last signed in (plan 43: System → Users)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    system_admin: Mapped["SystemAdmin | None"] = relationship(
        back_populates="user", uselist=False, foreign_keys="SystemAdmin.user_id"
    )


class SystemAdmin(Base):
    __tablename__ = "system_admins"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    is_root: Mapped[bool] = mapped_column(Boolean, default=False)
    permissions: Mapped[list] = mapped_column(JSON, default=list)
    created_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped[User] = relationship(back_populates="system_admin", foreign_keys=[user_id])


class SystemSetting(Base):
    """Instance-wide settings edited by system admins (e.g. upload limits). Value is JSON."""

    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


# ---------------------------------------------------------------------------
# Sagas, members and groups
# ---------------------------------------------------------------------------


class Saga(Base):
    __tablename__ = "sagas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    ruleset_key: Mapped[str] = mapped_column(String(80))
    live_stage_id: Mapped[int | None] = mapped_column(
        ForeignKey("stages.id", ondelete="SET NULL", use_alter=True, name="fk_sagas_live_stage"), nullable=True
    )
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False)
    # Default display template per kind and type: {"character": {"pc": template_id, ...}}
    display_defaults: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # The Saga's own Saga template (variables, types, starting content), edited on the Template page. None: the
    # built-in one named by ruleset_key, until the first edit. template_version changes with every edit.
    template: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    template_version: Mapped[int] = mapped_column(Integer, default=1, server_default="1")
    # The Saga template's starting categories and groups were created (once: deleted defaults stay deleted)
    template_applied: Mapped[bool] = mapped_column(Boolean, default=False)
    # In-world calendar (domain/calendar.py; None: the Saga template's, else Twelve Moons) and "today in the story"
    calendar: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    story_date: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # The live link's secret (/live/<token>: the live Stage as a viewer, no sign-in); None: the link is off
    live_token: Mapped[str | None] = mapped_column(String(40), nullable=True, unique=True)
    # The Saga's settings (Saga → Settings): see services/access.SAGA_SETTINGS; missing ones are their defaults
    settings: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SagaMember(Base):
    __tablename__ = "saga_members"
    __table_args__ = (UniqueConstraint("saga_id", "user_id", name="uq_member_saga_user"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(20))  # admin | player | viewer
    # The member's name in this Saga (plan 42: names are each Saga's, not the account's); empty: the login
    display_name: Mapped[str] = mapped_column(String(120), default="", server_default="")
    # Cosmetics the member picks (Saga → User): their colour (token borders, pings; None: one from the palette)
    # and dice style (the dice roller to come)
    color: Mapped[str | None] = mapped_column(String(7), nullable=True)
    die_style: Mapped[str] = mapped_column(String(20), default="minimal", server_default="minimal")
    # Performance, on this member's screen (Saga → User): dice without animations; plain dice instead of styles
    dice_still: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    dice_simple: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    # Plan 65: the tactical map on their screen: anti-aliasing, contact shadows (off: lighter to draw)
    tactical_aa: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    tactical_shadows: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    # Plan 120: the characters they control (ids, oldest first), kept by services/controlled.py; None: not worked out yet
    characters: Mapped[list | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    # When the member last opened this Saga (plan 43: a Saga's last login, System → Sagas)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship()


class Group(Base):
    """A member group (visibility). Groups of characters are CharacterGroup."""

    __tablename__ = "groups"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    # Default groups have a key (admins, players, viewers); custom groups have none.
    key: Mapped[str | None] = mapped_column(String(20), nullable=True)
    name: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class GroupMember(Base):
    """Membership of custom groups. Default groups follow the member's role and have no rows here."""

    __tablename__ = "group_members"

    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id", ondelete="CASCADE"), primary_key=True)
    member_id: Mapped[int] = mapped_column(ForeignKey("saga_members.id", ondelete="CASCADE"), primary_key=True, index=True)


# ---------------------------------------------------------------------------
# Resources and files
# ---------------------------------------------------------------------------


class Resource(Base):
    __tablename__ = "resources"
    __table_args__ = (Index("ix_resources_saga_kind", "saga_id", "kind"),)  # lists: a Saga's characters, items...

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(40))  # document | character | location | item | event
    type: Mapped[str] = mapped_column(String(80))  # ruleset type key, e.g. pc, npc
    name: Mapped[str] = mapped_column(String(200))  # copy of the "name" attribute, for lists and search
    attributes: Mapped[dict] = mapped_column(JSON, default=dict)
    visibility: Mapped[dict] = mapped_column(JSON, default=dict)
    # How non-admins see the name: {"alias": "Hooded figure" | None, "hide_name": bool}
    presentation: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # Characters: whether Sets get instances of them (their type says what new ones start with; plan 40)
    instanceable: Mapped[bool] = mapped_column(Boolean, default=False)
    # Characters: an inactive one stays out of Actor Sets and of what happens to its groups (resting, retired)
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")
    # Documents, items, locations: the folder they're filed in (one level); None = not in a folder. A folder
    # that has its own visibility overrides the resource's (services/resources.effective_visibility).
    folder_id: Mapped[int | None] = mapped_column(
        ForeignKey("resource_folders.id", ondelete="SET NULL"), nullable=True, index=True
    )
    # Its owners (member ids; the DM's), for kinds without a controllers variable (characters: Players in control)
    owners: Mapped[list | None] = mapped_column(JSON, nullable=True)
    # Characters: who can edit what the Saga template opens to "its players" (a visibility; None: the owners)
    editors: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # Characters: their archetypes, each at a level ([{"key", "level"}]; domain/archetypes.py): more variables
    archetypes: Mapped[list | None] = mapped_column(JSON, nullable=True)
    # Characters: how they were built (plan 100, domain/build.py): their picks by choice, generated scores, archetypes
    # given by hand, and what their bonuses add now; `archetypes` is what it works out to
    build: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # The DM's tags (any kind; e.g. "dungeon", "capital"), seen by whoever sees the resource
    tags: Mapped[list | None] = mapped_column(JSON, nullable=True)
    # Characters: the conditions on them (plan 76: domain/conditions.py's applied conditions); an instance's are its card's
    conditions: Mapped[list | None] = mapped_column(JSON, nullable=True)
    created_by_member_id: Mapped[int | None] = mapped_column(
        ForeignKey("saga_members.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    map: Mapped["LocationMap | None"] = relationship(uselist=False, cascade="all, delete-orphan", passive_deletes=True)
    folder: Mapped["ResourceFolder | None"] = relationship(lazy="selectin")


class LocationMap(Base):
    """A location's map: pictures, grid, fog per member group, links on tiles, paths. See domain/maps.py."""

    __tablename__ = "location_maps"

    resource_id: Mapped[int] = mapped_column(ForeignKey("resources.id", ondelete="CASCADE"), primary_key=True)
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    version: Mapped[int] = mapped_column(Integer, default=1)  # changes with every edit (players' composed picture)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ResourceFolder(Base):
    """A folder the DM files resources of one kind in (documents, items, locations). One level: no sub-folders.
    Its visibility: None inherits (its resources keep theirs), else it overrides theirs. Members see a folder when
    it's shown to them or holds something they see. See docs/concepts/rulesets.md ("Folders")."""

    __tablename__ = "resource_folders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(40))  # the resource kind it holds: document | item | location
    name: Mapped[str] = mapped_column(String(80))
    visibility: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RelationshipType(Base):
    """A member group's own relationship type, on top of the app's predefined ones (domain/relationships.py)."""

    __tablename__ = "relationship_types"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id", ondelete="CASCADE"), index=True)
    label: Mapped[str] = mapped_column(String(60))
    inverse: Mapped[str] = mapped_column(String(60), default="")  # "killed by": read from the other side
    directed: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Relationship(Base):
    """A typed link between two resources ("A killed B"), user data. It belongs to one member group: what that
    group knows. See docs/concepts/relationships.md."""

    __tablename__ = "relationships"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id", ondelete="CASCADE"), index=True)
    from_id: Mapped[int] = mapped_column(ForeignKey("resources.id", ondelete="CASCADE"), index=True)
    to_id: Mapped[int] = mapped_column(ForeignKey("resources.id", ondelete="CASCADE"), index=True)
    # A predefined type (its key) or the group's own (its id)
    type_key: Mapped[str | None] = mapped_column(String(40), nullable=True)
    type_id: Mapped[int | None] = mapped_column(ForeignKey("relationship_types.id"), nullable=True)
    note: Mapped[str] = mapped_column(String(300), default="")
    start_date: Mapped[int | None] = mapped_column(Integer, nullable=True)  # None: always
    end_date: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # The event it started at (its relationship sub-event); owns_event: the event was made for it
    event_id: Mapped[int | None] = mapped_column(ForeignKey("resources.id", ondelete="SET NULL"), nullable=True, index=True)
    owns_event: Mapped[bool] = mapped_column(Boolean, default=False)
    # A revealed copy: the relationship it was copied from
    source_id: Mapped[int | None] = mapped_column(ForeignKey("relationships.id", ondelete="SET NULL"), nullable=True)
    created_by_member_id: Mapped[int | None] = mapped_column(ForeignKey("saga_members.id", ondelete="SET NULL"), nullable=True)
    created_role: Mapped[str] = mapped_column(String(20), default="admin")  # admin | player
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    # Plan 88: made by the app from a document (`subject`: its main subject; `cited`: a citation in its text), read by
    # whoever sees the document, never edited by hand
    system: Mapped[str | None] = mapped_column(String(12), nullable=True)


class SubEvent(Base):
    """A resource sub-event: what happened to one resource in an event ("Old Bridge: discovered"). Relationship
    sub-events are relationships with event_id. See docs/concepts/events.md."""

    __tablename__ = "sub_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("resources.id", ondelete="CASCADE"), index=True)
    resource_id: Mapped[int] = mapped_column(ForeignKey("resources.id", ondelete="CASCADE"), index=True)
    what: Mapped[str] = mapped_column(String(40))
    note: Mapped[str] = mapped_column(String(300), default="")
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Era(Base):
    """A named in-world period ("The Long War"): a start date and an end date (None while it goes on)."""

    __tablename__ = "eras"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    start_date: Mapped[int] = mapped_column(Integer)
    end_date: Mapped[int | None] = mapped_column(Integer, nullable=True)
    color: Mapped[str] = mapped_column(String(7), default="#b08a3e")
    note: Mapped[str] = mapped_column(String(300), default="")
    visibility: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class FogPreset(Base):
    """How map Sets draw the fog of war (display, style, colours, controls), built by the DM. See domain/fog.py."""

    __tablename__ = "fog_presets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    look: Mapped[dict] = mapped_column(JSON, default=dict)


class CharacterGroup(Base):
    """A set of characters that go together (a party, an encounter). Not a member group (see Group)."""

    __tablename__ = "character_groups"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    player_party: Mapped[bool] = mapped_column(Boolean, default=False)
    active: Mapped[bool] = mapped_column(Boolean, default=False)
    favorite: Mapped[bool] = mapped_column(Boolean, default=False)
    # Its cards' color (current-turn highlight, "group" colored values)
    color: Mapped[str] = mapped_column(String(9), default="#6cc9e0", server_default="#6cc9e0")
    # Its values of the Saga template's group variables (Ruleset.group_attributes)
    attributes: Mapped[dict] = mapped_column(JSON, default=dict)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    members: Mapped[list["CharacterGroupMember"]] = relationship(
        cascade="all, delete-orphan", order_by="CharacterGroupMember.sort_order"
    )


class CharacterGroupAlliance(Base):
    """Two character groups' alliance (plan 62): allies or enemies; none: neutral. One row per pair (group_a < group_b)."""

    __tablename__ = "character_group_alliances"

    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    group_a: Mapped[int] = mapped_column(ForeignKey("character_groups.id", ondelete="CASCADE"), primary_key=True)
    group_b: Mapped[int] = mapped_column(ForeignKey("character_groups.id", ondelete="CASCADE"), primary_key=True)
    state: Mapped[str] = mapped_column(String(10))


class CharacterGroupMember(Base):
    __tablename__ = "character_group_members"

    group_id: Mapped[int] = mapped_column(ForeignKey("character_groups.id", ondelete="CASCADE"), primary_key=True)
    resource_id: Mapped[int] = mapped_column(ForeignKey("resources.id", ondelete="CASCADE"), primary_key=True, index=True)
    count: Mapped[int] = mapped_column(Integer, default=1)  # instanceable characters: how many instances
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class CharacterToken(Base):
    """Plan 105: a character token the DM gave a player: while they hold it they may create a character, built to
    its level (and of its type, when given); creating one uses it up."""

    __tablename__ = "character_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    member_id: Mapped[int] = mapped_column(ForeignKey("saga_members.id", ondelete="CASCADE"), index=True)
    level: Mapped[int] = mapped_column(Integer, default=1)
    type_key: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DisplayTemplate(Base):
    """How a kind's resources (characters for now) are displayed in each display mode. See domain/display.py."""

    __tablename__ = "display_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(40), default="character")
    name: Mapped[str] = mapped_column(String(120))
    config: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class StoredFile(Base):
    """Uploaded file. The bytes stay in Postgres (Railway-safe; object storage later) and load only when read
    (`data` is deferred: checks and lists read the other columns). See docs/implementation/31-performance-overhaul.md."""

    __tablename__ = "files"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    category: Mapped[str] = mapped_column(String(40), default="character")
    content_type: Mapped[str] = mapped_column(String(100))
    size: Mapped[int] = mapped_column(Integer)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    created_by_member_id: Mapped[int | None] = mapped_column(
        ForeignKey("saga_members.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    # When a storage cleanup first found nothing using it (plan 95, services/cleanup.py); None: in use, or not checked
    unused_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class FileVariant(Base):
    """A picture made smaller (WebP, `width` px wide) for small places: cards, lists, avatars. Made the first time
    it's asked for (`/api/files/{id}?w=`), then kept; it goes with its file."""

    __tablename__ = "file_variants"
    __table_args__ = (UniqueConstraint("file_id", "width", name="uq_file_variants_file_width"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    file_id: Mapped[int] = mapped_column(ForeignKey("files.id", ondelete="CASCADE"), index=True)
    width: Mapped[int] = mapped_column(Integer)
    content_type: Mapped[str] = mapped_column(String(100))
    size: Mapped[int] = mapped_column(Integer)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ---------------------------------------------------------------------------
# Stages
# ---------------------------------------------------------------------------


class Environment(Base):
    """An EFX environment, built by the DM: three layers of effects (far, near, fore) shown by a Stage's EFX Sets; or
    (kind "weather", plan 48) a map weather: its foreground drawn over a map. See domain/efx.py and docs/concepts/efx.md."""

    __tablename__ = "environments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    kind: Mapped[str] = mapped_column(String(16), default="stage", server_default="stage")
    far: Mapped[dict] = mapped_column(JSON, default=dict)
    near: Mapped[dict] = mapped_column(JSON, default=dict)
    fore: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ActionEffect(Base):
    """An action effect (plan 141), built by the DM: layers played over a character when something is done, and what
    it plays for. Its `data` is checked by domain/action_effects.py."""

    __tablename__ = "action_effects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Stage(Base):
    __tablename__ = "stages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(160))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    # canvas: Sets on a pannable, zoomable world; interface: Sets fixed to the screen (anchors, % sizes)
    # New Stages: interface (services/stages.create_stage); rows from before kept theirs (canvas)
    layout: Mapped[str] = mapped_column(String(20), default="interface", server_default="canvas")
    # Its environment (EFX): what its EFX Sets (far, near, fore) show; switched live from the Stage's EFX control
    environment_id: Mapped[int | None] = mapped_column(ForeignKey("environments.id", ondelete="SET NULL"), nullable=True)
    # Controls the Stage itself offers (no Set needed): {"efx": switch the environment (the DM's), "actions": run the
    # Saga template's actions (the DM and players), "stages": make any Stage live (the DM's)}; missing: on
    # (services/stages.controls_of)
    controls: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # Paused by the DM (plan 58): while it's the live Stage, players and viewers can't act on it (nor run actions)
    paused: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    sets: Mapped[list["StageSet"]] = relationship(
        back_populates="stage", cascade="all, delete-orphan", order_by="StageSet.layer"
    )


class StageSet(Base):
    __tablename__ = "stage_sets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    stage_id: Mapped[int] = mapped_column(ForeignKey("stages.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(String(60))
    name: Mapped[str] = mapped_column(String(160))
    x: Mapped[int] = mapped_column(Integer, default=0)
    y: Mapped[int] = mapped_column(Integer, default=0)
    width: Mapped[int] = mapped_column(Integer, default=800)
    height: Mapped[int] = mapped_column(Integer, default=500)
    layer: Mapped[int] = mapped_column(Integer, default=0)
    # No background, border or title bar for players: lets Sets sit over a background image
    transparent: Mapped[bool] = mapped_column(Boolean, default=False)
    # Put away for now (the eye on its toolbar): drawn for no one, players don't even get it; the DM keeps its main
    # toolbar to bring it back
    off: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    # Interface layout: where it sits on the screen {anchor, width, height, x, y} (% of the screen); see
    # domain/stage_layout.py
    screen: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # Where its toolbars sit, what the DM changed from the Set type's defaults: {key: {anchor, vertical, x, y,
    # size, hidden, outside}}; see domain/stage_layout.py
    toolbars: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    visibility: Mapped[dict] = mapped_column(JSON, default=dict)
    config: Mapped[dict] = mapped_column(JSON, default=dict)

    stage: Mapped[Stage] = relationship(back_populates="sets")
    actors: Mapped[list["StageActor"]] = relationship(
        back_populates="stage_set", cascade="all, delete-orphan", order_by="StageActor.sort_order"
    )


class StageActor(Base):
    __tablename__ = "stage_actors"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    set_id: Mapped[int] = mapped_column(ForeignKey("stage_sets.id", ondelete="CASCADE"), index=True)
    resource_id: Mapped[int | None] = mapped_column(ForeignKey("resources.id", ondelete="CASCADE"), nullable=True, index=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    position: Mapped[dict] = mapped_column(JSON, default=dict)  # {x, y} inside the Set (free layouts)
    visibility: Mapped[dict] = mapped_column(JSON, default=dict)
    config: Mapped[dict] = mapped_column(JSON, default=dict)

    stage_set: Mapped[StageSet] = relationship(back_populates="actors")
    resource: Mapped[Resource | None] = relationship()


class LiveFreeze(Base):
    """Plan 113: the live Stage as a player or viewer saw it when the DM paused the game (`member_id` None: the live
    link's guest). While the live Stage is paused they get this view, whatever the DM changes; resuming deletes it."""

    __tablename__ = "live_freezes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    member_id: Mapped[int | None] = mapped_column(ForeignKey("saga_members.id", ondelete="CASCADE"), nullable=True)
    view: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class DocumentBookmark(Base):
    """A member's bookmark in a document (plan 88): a passage of a text page (`text`: anchor {quote, prefix, suffix})
    or a region of a picture page (`region`: anchor {x, y, w, h}, 0..1 of the picture). Seen by its member, the DM, and
    whoever its member shares their bookmarks on that document with (DocumentBookmarkShare)."""

    __tablename__ = "document_bookmarks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("resources.id", ondelete="CASCADE"), index=True)
    member_id: Mapped[int] = mapped_column(ForeignKey("saga_members.id", ondelete="CASCADE"), index=True)
    page_id: Mapped[str] = mapped_column(String(40))
    kind: Mapped[str] = mapped_column(String(10))
    anchor: Mapped[dict] = mapped_column(JSON, default=dict)
    note: Mapped[str] = mapped_column(String(200), default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DocumentBookmarkShare(Base):
    """Who sees a member's bookmarks on a document (plan 88): a visibility (member groups, members); none: only the
    member and the DM."""

    __tablename__ = "document_bookmark_shares"
    __table_args__ = (UniqueConstraint("document_id", "member_id", name="uq_bookmark_share"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("resources.id", ondelete="CASCADE"), index=True)
    member_id: Mapped[int] = mapped_column(ForeignKey("saga_members.id", ondelete="CASCADE"), index=True)
    visibility: Mapped[dict] = mapped_column(JSON, default=dict)


class UndoStep(Base):
    """One step of an undo stack (plan 75): a Stage's Play or Build stack, or a map's. `changes`: the rows the step
    changed, each as it was before and after it ({"table", "key", "before", "after"}; services/undo.py)."""

    __tablename__ = "undo_steps"
    __table_args__ = (Index("ix_undo_steps_stack", "scope", "scope_id", "stack"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    saga_id: Mapped[int] = mapped_column(ForeignKey("sagas.id", ondelete="CASCADE"), index=True)
    scope: Mapped[str] = mapped_column(String(10))  # stage | map
    scope_id: Mapped[int] = mapped_column(Integer)  # the Stage's id, or the map's location
    stack: Mapped[str] = mapped_column(String(10))  # play | build | map
    label: Mapped[str] = mapped_column(String(300))
    member_id: Mapped[int | None] = mapped_column(ForeignKey("saga_members.id", ondelete="SET NULL"), nullable=True)
    changes: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    # Undone (it waits in Redo) since then; None: done
    undone_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Spellbook(Base):
    """An account's spellbook (plan 122, the home page's Spellbook tool): a name and what the spellbook page keeps
    (`data`: its character, spells, uses and options, as the page stores them). An account's own: no Saga."""

    __tablename__ = "spellbooks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
