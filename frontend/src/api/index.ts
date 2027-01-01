/** Typed API calls. Each mutation is one named command (UX-6): buttons, shortcuts and later voice/AI call the same. */
import type { FogLook } from '../maps/shader'
import { request, upload } from './client'
import { withPacks } from './packs'
import type {
  ActionEffect,
  ActionEffectCatalog,
  ActionEffectTargets,
  Bookmark,
  RandomDescription,
  RandomEnvironmentResult,
  RandomRow,
  CreatureRef,
  PickableCreature,
  UndoResult,
  PaintPack,
  PaintStyleSummary,
  Account,
  SystemSagaDetail,
  SystemSagaRow,
  ActionActors,
  ActionResult,
  Calendar,
  CalendarView,
  CharacterGroup,
  DisplayTemplate,
  DisplayTemplates,
  EfxCatalog,
  Environment,
  EnvironmentKind,
  Era,
  EventView,
  FogPreset,
  GraphData,
  GraphQuery,
  LocationMap,
  Me,
  Presentation,
  Relationship,
  RelationshipBody,
  RelationshipType,
  Resource,
  ResourceActions,
  AbilityWays,
  Spellbook,
  Spellbooks,
  ResourceFolder,
  Ruleset,
  SagaOverview,
  SagaCover,
  SagaSettings,
  PlayerColorRules,
  SagaTemplateDoc,
  SagaTemplateView,
  TemplateFile,
  TemplatePart,
  TemplateSource,
  PartMode,
  ImportPreview,
  BuildCheck,
  TokensOverview,
  CharacterBuild,
  SetTypeInfo,
  Sheet,
  SheetPreview,
  StageLayout,
  StageSummary,
  StageView,
  TemplateConfig,
  Timeline,
  UploadCategory,
  UploadedFile,
  UploadLimits,
  CleanupRun,
  CleanupSettings,
  StorageOverview,
  Visibility,
} from './types'

const s = (sagaId: number) => `/api/sagas/${sagaId}`

type ResourceBody = {
  attributes?: Record<string, unknown>
  visibility?: Visibility
  presentation?: Presentation
  /** A character moved to another type (the DM). */
  type?: string
  instanceable?: boolean
  group_ids?: number[]
  tags?: string[]
  /** Plan 100: its build (picks, scores, archetypes by hand); the server works out its archetypes and values. */
  build?: CharacterBuild
  /** Plan 105: its building session ends: its choices are locked. */
  done?: boolean
  /** 0 takes it out of its folder. */
  folder_id?: number | null
  /** Kinds without Players in control: its owners. */
  owners?: number[]
  /** Characters: who can edit. */
  editors?: Visibility
  /** Characters: inactive ones stay off Actor Sets and their groups. */
  active?: boolean
  /** Documents (plan 88): its main subject (null: none). */
  subject_id?: number | null
}

export const api = {
  login: (login: string, password: string) =>
    request<{ token: string }>('/api/auth/login', { method: 'POST', body: { login, password } }),
  me: () => request<Me>('/api/me'),

  // System administration
  permissions: () => request<{ key: string; description: string }[]>('/api/system/permissions'),
  rulesets: () => request<{ key: string; name: string; version: string }[]>('/api/system/rulesets'),
  systemAdmins: () =>
    request<{ user_id: number; login: string; is_root: boolean; permissions: string[] }[]>(
      '/api/system/admins',
    ),
  createSystemAdmin: (body: { login: string; password: string; permissions: string[] }) =>
    request('/api/system/admins', { method: 'POST', body }),
  updateSystemAdmin: (userId: number, permissions: string[]) =>
    request(`/api/system/admins/${userId}`, { method: 'PATCH', body: { permissions } }),
  /** The account stops being a system admin (it stays an account, in its Sagas). */
  removeSystemAdmin: (userId: number) => request<void>(`/api/system/admins/${userId}`, { method: 'DELETE' }),
  /** Accounts to pick as a new Saga's DM: logins with `q` (2 letters or more). */
  searchLogins: (q: string) => request<{ user_id: number; login: string }[]>(`/api/system/logins?q=${encodeURIComponent(q)}`),
  /** System → Users (plan 42): accounts whose login has `q`. */
  accounts: (q = '') => request<Account[]>(`/api/system/users?q=${encodeURIComponent(q)}`),
  createAccount: (body: { login: string; password: string }) => request<Account>('/api/system/users', { method: 'POST', body }),
  /** A system admin changes an account: login, can it sign in, a new password. */
  updateAccountAsAdmin: (userId: number, body: { login?: string; is_active?: boolean; password?: string }) =>
    request<Account>(`/api/system/users/${userId}`, { method: 'PATCH', body }),
  deleteAccount: (userId: number) => request<void>(`/api/system/users/${userId}`, { method: 'DELETE' }),
  /** A page of Sagas (plan 43): names with `q`, active or not, ordered by last login, name, newest or oldest. */
  allSagas: (params: { q?: string; order?: string; status?: string; offset?: number; limit?: number } = {}) =>
    request<{ total: number; offset: number; limit: number; sagas: SystemSagaRow[] }>(
      `/api/system/sagas?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))}`,
    ),
  /** One Saga's page: its numbers, files and members. */
  systemSaga: (sagaId: number) => request<SystemSagaDetail>(`/api/system/sagas/${sagaId}`),
  /** Turn a Saga on or off (off: its members can't open it). */
  setSagaActive: (sagaId: number, active: boolean) =>
    request<SystemSagaDetail>(`/api/system/sagas/${sagaId}`, { method: 'PATCH', body: { active } }),
  /** Delete a Saga and everything in it; `confirm` is its name, typed. */
  deleteSaga: (sagaId: number, confirm: string) =>
    request<void>(`/api/system/sagas/${sagaId}?confirm=${encodeURIComponent(confirm)}`, { method: 'DELETE' }),
  /** Make someone a DM of the Saga: an existing account (a member: made DM) or a new one. */
  addSagaDm: (sagaId: number, body: { account: 'existing' | 'new'; login: string; password?: string | null; display_name: string }) =>
    request<SystemSagaDetail>(`/api/system/sagas/${sagaId}/admins`, { method: 'POST', body }),
  createSaga: (body: {
    name: string
    ruleset_key: string
    admin_login: string
    admin_password: string | null
    admin_display_name: string
    /** The DM: an existing account or a new one (plan 42). */
    admin_account: 'existing' | 'new'
    /** A Saga template file (instead of a built-in one). */
    template?: SagaTemplateDoc | TemplateFile | null
  }) => request<SystemSagaRow>('/api/system/sagas', { method: 'POST', body }),

  // Saga
  saga: (sagaId: number) => request<SagaOverview>(s(sagaId)),
  /** My account: its password (with the current one). */
  updateAccount: (body: { password?: string; new_password?: string }) =>
    request<Me>('/api/me', { method: 'PATCH', body }),
  /** My display name, colour and dice options in this Saga. */
  updateMyMember: (sagaId: number, body: { display_name?: string; color?: string | null; die_style?: string; dice_still?: boolean; dice_simple?: boolean
    tactical_aa?: boolean; tactical_shadows?: boolean }) =>
    request<SagaOverview>(`${s(sagaId)}/me`, { method: 'PATCH', body }),
  /** A member acting on a Set of the live Stage (the dice tray: add dice, roll). */
  act: (sagaId: number, setId: number, name: string, args: Record<string, unknown> = {}) =>
    request<{ ok: boolean }>(`${s(sagaId)}/sets/${setId}/act`, { method: 'POST', body: { name, args } }),
  /** Command: ping a tile of a map Set on the live Stage (players and the DM). */
  /** Dragging a token (plan 39; plan 58: whoever may move it): the tile it would land on (null: the drag ended), for
   *  the others to see. */
  tokenDrag: (sagaId: number, setId: number, token: string, tile: [number, number] | null, dropped = false) =>
    request<{ ok: boolean }>(`${s(sagaId)}/sets/${setId}/token-drag`, { method: 'POST', body: { token, tile, dropped } }),
  /** A move being planned (plan 59): its route (null: no plan any more), for the others to see. */
  tokenRoute: (sagaId: number, setId: number, token: string, path: [number, number][] | null) =>
    request<{ ok: boolean }>(`${s(sagaId)}/sets/${setId}/token-route`, { method: 'POST', body: { token, path } }),
  ping: (sagaId: number, setId: number, tile: [number, number]) =>
    request<{ ok: boolean }>(`${s(sagaId)}/sets/${setId}/ping`, { method: 'POST', body: { tile } }),
  /** Command: use an item from a character's inventory (one less on its counter). */
  useItem: (sagaId: number, characterId: number, itemId: number) =>
    request<Resource>(`${s(sagaId)}/resources/${characterId}/use-item`, { method: 'POST', body: { item_id: itemId } }),
  /** Command: change the Saga's settings (its admins). */
  updateSettings: (sagaId: number, changes: Partial<SagaSettings>) =>
    request<SagaSettings>(`${s(sagaId)}/settings`, { method: 'PATCH', body: changes }),
  /** Command: the Saga's cover, one of its uploads, or none (its admins). */
  setCover: (sagaId: number, fileId: number | null, fill?: string) =>
    request<{ cover: SagaCover | null }>(`${s(sagaId)}/cover`, { method: 'PUT', body: { file_id: fileId, fill } }),
  /** Command: how the Saga's players get their colour (its admins; plan 108). */
  updatePlayerColors: (sagaId: number, changes: Partial<Omit<PlayerColorRules, 'dm'>> & { reset?: boolean }) =>
    request<SagaOverview>(`${s(sagaId)}/player-colors`, { method: 'PATCH', body: changes }),
  /** The live link: on/off, or a new one (the old address stops). */
  setLiveLink: (sagaId: number, on: boolean) =>
    request<{ live_token: string | null }>(`${s(sagaId)}/live-link`, { method: 'PUT', body: { on } }),
  newLiveLink: (sagaId: number) => request<{ live_token: string }>(`${s(sagaId)}/live-link/new`, { method: 'POST' }),
  /** The live link's screen (no sign-in). */
  liveScreen: (token: string) =>
    request<{ saga: { id: number; name: string; calendar: Calendar; story_date: number }; stage: StageView | null }>(`/api/live/${encodeURIComponent(token)}`),
  ruleset: (sagaId: number) => request<Ruleset>(`${s(sagaId)}/ruleset`).then(withPacks),
  /** Add someone: an existing account, or a new one made for this Saga (plan 42). */
  addMember: (sagaId: number, body: { account: 'existing' | 'new'; login: string; password?: string | null; display_name: string; role: string }) =>
    request<SagaOverview>(`${s(sagaId)}/members`, { method: 'POST', body }),
  /** The DM looking up accounts to add (logins with `q`, 2 letters or more; not in the Saga yet). */
  searchAccounts: (sagaId: number, q: string) =>
    request<{ user_id: number; login: string }[]>(`${s(sagaId)}/accounts?q=${encodeURIComponent(q)}`),
  updateMember: (sagaId: number, memberId: number, role: string) =>
    request<SagaOverview>(`${s(sagaId)}/members/${memberId}`, { method: 'PATCH', body: { role } }),
  removeMember: (sagaId: number, memberId: number) =>
    request<SagaOverview>(`${s(sagaId)}/members/${memberId}`, { method: 'DELETE' }),
  saveGroup: (sagaId: number, groupId: number | null, name: string, member_ids: number[]) =>
    groupId === null
      ? request<SagaOverview>(`${s(sagaId)}/groups`, { method: 'POST', body: { name, member_ids } })
      : request<SagaOverview>(`${s(sagaId)}/groups/${groupId}`, { method: 'PUT', body: { name, member_ids } }),
  deleteGroup: (sagaId: number, groupId: number) =>
    request<SagaOverview>(`${s(sagaId)}/groups/${groupId}`, { method: 'DELETE' }),

  // Resources
  resources: (sagaId: number, kind?: string) =>
    request<Resource[]>(`${s(sagaId)}/resources${kind ? `?kind=${kind}` : ''}`),
  resource: (sagaId: number, id: number) => request<Resource>(`${s(sagaId)}/resources/${id}`),
  createResource: (sagaId: number, body: ResourceBody & { kind: string; type?: string; attributes: Record<string, unknown> }) =>
    request<Resource>(`${s(sagaId)}/resources`, { method: 'POST', body }),
  updateResource: (sagaId: number, id: number, body: ResourceBody) =>
    request<Resource>(`${s(sagaId)}/resources/${id}`, { method: 'PATCH', body }),
  changeCounter: (sagaId: number, id: number, key: string, change: { delta?: number; current?: number }) =>
    request<Resource>(`${s(sagaId)}/resources/${id}/counter`, { method: 'POST', body: { key, ...change } }),
  deleteResource: (sagaId: number, id: number) => request(`${s(sagaId)}/resources/${id}`, { method: 'DELETE' }),
  // Bookmarks in documents (plan 88)
  bookmarks: (sagaId: number, documentId: number) =>
    request<{ bookmarks: Bookmark[]; sharing: Visibility }>(`${s(sagaId)}/resources/${documentId}/bookmarks`),
  addBookmark: (sagaId: number, documentId: number, body: { page_id: string; kind: Bookmark['kind']; anchor: Bookmark['anchor']; note?: string }) =>
    request<Bookmark>(`${s(sagaId)}/resources/${documentId}/bookmarks`, { method: 'POST', body }),
  deleteBookmark: (sagaId: number, bookmarkId: number) => request<void>(`${s(sagaId)}/bookmarks/${bookmarkId}`, { method: 'DELETE' }),
  shareBookmarks: (sagaId: number, documentId: number, visibility: Visibility) =>
    request<{ sharing: Visibility }>(`${s(sagaId)}/resources/${documentId}/bookmarks/sharing`, { method: 'PUT', body: { visibility } }),
  uploadFile: (sagaId: number, file: Blob, category: UploadCategory, filename = 'picture') =>
    upload<UploadedFile>(`${s(sagaId)}/files`, file, filename, { category }),
  uploadLimits: () => request<UploadLimits>('/api/upload-limits'),
  updateUploadLimits: (categories: Partial<Record<UploadCategory, { max_mb: number; max_px: number; max_count: number }>>) =>
    request<UploadLimits>('/api/system/settings/upload-limits', { method: 'PUT', body: { categories } }),
  /** System → Storage (plan 95): the database's space, the cleanup's days and its last run. */
  systemStorage: () => request<StorageOverview>('/api/system/storage'),
  updateCleanup: (settings: Partial<CleanupSettings>) =>
    request<StorageOverview>('/api/system/settings/cleanup', { method: 'PUT', body: settings }),
  /** Clean up now: the undo history and unused pictures past their days are deleted. */
  runCleanup: () => request<{ result: CleanupRun; overview: StorageOverview }>('/api/system/storage/cleanup', { method: 'POST' }),

  // Display templates and sheets
  displayTemplates: (sagaId: number) => request<DisplayTemplates>(`${s(sagaId)}/display-templates`),
  createTemplate: (sagaId: number, name: string, copyFrom: number | null = null, kind: 'character' | 'item' = 'character') =>
    request<DisplayTemplate>(`${s(sagaId)}/display-templates`, { method: 'POST', body: { name, copy_from: copyFrom, kind } }),
  updateTemplate: (sagaId: number, id: number, body: { name?: string; color?: string; modes?: TemplateConfig['modes']; token_style?: TemplateConfig['token_style']; visual?: TemplateConfig['visual'] }) =>
    request<DisplayTemplate>(`${s(sagaId)}/display-templates/${id}`, { method: 'PATCH', body }),
  deleteTemplate: (sagaId: number, id: number) => request(`${s(sagaId)}/display-templates/${id}`, { method: 'DELETE' }),
  /** A category's default template (null: follow its type's). */
  setTypeTemplate: (sagaId: number, kind: string, type: string, templateId: number) =>
    request<DisplayTemplates['defaults']>(`${s(sagaId)}/display-defaults`, { method: 'PUT', body: { kind, type, template_id: templateId } }),
  templatePreview: (sagaId: number, id: number, resourceId: number) =>
    request<SheetPreview>(`${s(sagaId)}/display-templates/${id}/preview?resource_id=${resourceId}`),
  sheet: (sagaId: number, resourceId: number, setId?: number | null, actorId?: number | null) => {
    const query = [setId ? `set_id=${setId}` : '', actorId ? `actor_id=${actorId}` : ''].filter(Boolean).join('&')
    return request<Sheet>(`${s(sagaId)}/resources/${resourceId}/sheet${query ? `?${query}` : ''}`)
  },

  // Categories and groups of characters
  characterGroups: (sagaId: number) => request<CharacterGroup[]>(`${s(sagaId)}/character-groups`),
  createCharacterGroup: (sagaId: number, body: Partial<CharacterGroup>) =>
    request<CharacterGroup>(`${s(sagaId)}/character-groups`, { method: 'POST', body }),
  updateCharacterGroup: (sagaId: number, id: number, body: Partial<CharacterGroup>) =>
    request<CharacterGroup>(`${s(sagaId)}/character-groups/${id}`, { method: 'PATCH', body }),
  deleteCharacterGroup: (sagaId: number, id: number) => request(`${s(sagaId)}/character-groups/${id}`, { method: 'DELETE' }),

  // Actions (the Saga template's rules): list and run, on characters, items and groups. `targets` (plan 76): the
  // creatures picked for its Conditions lines ("On whom?")
  resourceActions: (sagaId: number, id: number) => request<ResourceActions>(`${s(sagaId)}/resources/${id}/actions`),
  /** Command: run an action on a character or item (all its changes, or none). */
  runResourceAction: (sagaId: number, id: number, key: string, targets?: CreatureRef[]) =>
    request<ActionResult>(`${s(sagaId)}/resources/${id}/actions/${encodeURIComponent(key)}`, { method: 'POST', body: targets ? { targets } : undefined }),
  /** Plan 122: the ways to use one of a character's archetypes (a spell: its slots), and using it (the live Stage's
   * ability Sets show it). */
  abilityWays: (sagaId: number, id: number, archetype: string) =>
    request<AbilityWays>(`${s(sagaId)}/resources/${id}/uses/${encodeURIComponent(archetype)}`),
  useAbility: (sagaId: number, id: number, archetype: string, action?: string) =>
    request<ActionResult | { used: true }>(`${s(sagaId)}/resources/${id}/use`, { method: 'POST', body: { archetype, action } }),
  // The Spellbook tool (plan 122): the account's spellbooks
  spellbooks: () => request<Spellbooks>('/api/spellbooks'),
  spellbook: (id: number) => request<Spellbook>(`/api/spellbooks/${id}`),
  createSpellbook: (body: { name: string; declared: boolean; copy_of?: number }) => request<Spellbook>('/api/spellbooks', { method: 'POST', body }),
  updateSpellbook: (id: number, body: { name?: string; data?: Record<string, string> }) => request<Spellbook>(`/api/spellbooks/${id}`, { method: 'PUT', body }),
  deleteSpellbook: (id: number) => request(`/api/spellbooks/${id}`, { method: 'DELETE' }),
  actionActors: (sagaId: number, stageId?: number) => request<ActionActors>(`${s(sagaId)}/actions/actors${stageId ? `?stage_id=${stageId}` : ''}`),
  /** Command (plan 145): run an action on several groups at once, as one result and one step. */
  runGroupsAction: (sagaId: number, groupIds: number[], key: string, targets?: CreatureRef[], onlyStage?: number) =>
    request<ActionResult>(`${s(sagaId)}/actions/groups/${encodeURIComponent(key)}`, { method: 'POST', body: { group_ids: groupIds, ...(targets ? { targets } : {}), ...(onlyStage ? { stage_id: onlyStage } : {}) } }),
  groupActions: (sagaId: number, groupId: number) =>
    request<ResourceActions['actions']>(`${s(sagaId)}/character-groups/${groupId}/actions`),
  /** Command: run an action on a group (its characters' too, when it triggers theirs). `onlyStage` (plan 148): only
   *  on its characters with a card on that Stage. */
  runGroupAction: (sagaId: number, groupId: number, key: string, targets?: CreatureRef[], onlyStage?: number) =>
    request<ActionResult>(`${s(sagaId)}/character-groups/${groupId}/actions/${encodeURIComponent(key)}`, { method: 'POST', body: targets || onlyStage ? { ...(targets ? { targets } : {}), ...(onlyStage ? { stage_id: onlyStage } : {}) } : undefined }),
  /** Plan 76: an instance's actions (its card's), and running one on it (its own values). The DM's. */
  instanceActions: (sagaId: number, actorId: number) => request<ResourceActions>(`${s(sagaId)}/actors/${actorId}/actions`),
  runInstanceAction: (sagaId: number, actorId: number, key: string, targets?: CreatureRef[]) =>
    request<ActionResult>(`${s(sagaId)}/actors/${actorId}/actions/${encodeURIComponent(key)}`, { method: 'POST', body: targets ? { targets } : undefined }),

  // Conditions (plan 76): the DM's, each a step of the Stage it's done from
  /** The live Stage's creatures this member sees (an action's "On whom?"). */
  conditionCreatures: (sagaId: number) => request<PickableCreature[]>(`${s(sagaId)}/conditions/creatures`),
  /** Command: condition.apply: a template condition (`key`) or an ad-hoc one (`name`) on creatures. */
  applyCondition: (sagaId: number, body: { targets: CreatureRef[]; key?: string | null; name?: string; source?: CreatureRef | null;
    level?: number; params?: Record<string, number | string>; rounds?: number | null; note?: string; hidden?: boolean }) =>
    request<{ condition: string; applied: string[]; moved: string[]; lines: { kind: string; text: string }[] }>(`${s(sagaId)}/conditions/apply`, { method: 'POST', body }),
  /** Command: condition.remove. */
  removeCondition: (sagaId: number, creature: CreatureRef, id: string) =>
    request(`${s(sagaId)}/conditions/remove`, { method: 'POST', body: { creature, id } }),
  /** Command: condition.adjust: −/+ time, −/+ level, its note, hidden, parameters, source, rounds. */
  changeCondition: (sagaId: number, creature: CreatureRef, id: string, changes: { time?: number; level?: number; note?: string;
    hidden?: boolean; params?: Record<string, number | string>; source?: CreatureRef | null; rounds?: number | null }) =>
    request(`${s(sagaId)}/conditions/change`, { method: 'POST', body: { creature, id, changes } }),
  /** An ad-hoc condition into the template (the applied one becomes it). */
  conditionToTemplate: (sagaId: number, creature: CreatureRef, id: string) =>
    request<{ condition: string; key: string }>(`${s(sagaId)}/conditions/to-template`, { method: 'POST', body: { creature, id } }),

  // Stages
  setTypes: (sagaId: number) => request<SetTypeInfo[]>(`${s(sagaId)}/set-types`),
  live: (sagaId: number) => request<{ stage: StageView | null }>(`${s(sagaId)}/live`),
  setLive: (sagaId: number, stageId: number | null) =>
    request(`${s(sagaId)}/live`, { method: 'PUT', body: { stage_id: stageId } }),
  /** Plan 75: the Stage's undo stacks (the DM's): take back the last step (or a given one), or redo. */
  undoStage: (sagaId: number, stageId: number, stack: 'play' | 'build', stepId?: number) =>
    request<UndoResult & { stage: StageView }>(`${s(sagaId)}/stages/${stageId}/undo`, { method: 'POST', body: { stack, step_id: stepId } }),
  redoStage: (sagaId: number, stageId: number, stack: 'play' | 'build') =>
    request<UndoResult & { stage: StageView }>(`${s(sagaId)}/stages/${stageId}/redo`, { method: 'POST', body: { stack } }),
  /** Plan 75: the map editor's undo stack. */
  undoMap: (sagaId: number, locationId: number, layer: string | null) =>
    request<UndoResult & { map: LocationMap }>(`${s(sagaId)}/locations/${locationId}/map/undo`, { method: 'POST', body: { layer } }),
  redoMap: (sagaId: number, locationId: number, layer: string | null) =>
    request<UndoResult & { map: LocationMap }>(`${s(sagaId)}/locations/${locationId}/map/redo`, { method: 'POST', body: { layer } }),
  grabAttention: (sagaId: number, setId: number, actorId: number | null, target?: Record<string, unknown>) =>
    request(`${s(sagaId)}/attention`, { method: 'POST', body: { set_id: setId, actor_id: actorId, target } }),

  // The Saga's own Saga template (Template page)
  sagaTemplate: (sagaId: number) => request<SagaTemplateView>(`${s(sagaId)}/template`),
  templateCommand: (sagaId: number, name: string, args: Record<string, unknown>) =>
    request<SagaTemplateView>(`${s(sagaId)}/template/command`, { method: 'POST', body: { name, args } }),
  /** The template as a file in its parts (plan 99); `parts`: only those. */
  exportTemplate: (sagaId: number, parts?: TemplatePart[]) =>
    request<TemplateFile>(`${s(sagaId)}/template/export${parts ? `?parts=${parts.join(',')}` : ''}`),
  /** What a file holds and whether these choices would work (nothing changes). */
  importPreview: (sagaId: number, source: TemplateSource, modes?: Partial<Record<TemplatePart, PartMode>>) =>
    request<ImportPreview>(`${s(sagaId)}/template/import/preview`, { method: 'POST', body: { ...source, modes } }),
  /** Plan 104: the built-in templates a Saga can import from. */
  builtinTemplates: (sagaId: number) => request<{ key: string; name: string; version: string; description: string }[]>(`${s(sagaId)}/template/builtins`),
  /** A file into the Saga, each part skipped, added or replacing. */
  importTemplate: (sagaId: number, source: TemplateSource, modes?: Partial<Record<TemplatePart, PartMode>>) =>
    request<SagaTemplateView & { added: Record<string, number>; skipped_pictures?: { key: string; reason: string }[] }>(`${s(sagaId)}/template/import`, { method: 'POST', body: { ...source, modes } }),
  /** Plan 100: a character's build worked out, nothing saved (`build` omitted: the one it has). */
  checkBuild: (sagaId: number, resourceId: number, build?: CharacterBuild, fill?: string) =>
    request<BuildCheck>(`${s(sagaId)}/resources/${resourceId}/build`, { method: 'POST', body: { ...(build ? { build } : {}), ...(fill ? { fill } : {}) } }),
  /** ...for a character still to make, of a type. */
  checkNewBuild: (sagaId: number, type: string, build: CharacterBuild, fill?: string) =>
    request<BuildCheck>(`${s(sagaId)}/build`, { method: 'POST', body: { type, build, ...(fill ? { fill } : {}) } }),
  /** Plan 105: tokens (character tokens, level-ups, resets, points). */
  tokens: (sagaId: number) => request<TokensOverview>(`${s(sagaId)}/tokens`),
  giveToken: (sagaId: number, memberId: number, level: number | null, type?: string | null) =>
    request<TokensOverview>(`${s(sagaId)}/tokens`, { method: 'POST', body: { member_id: memberId, ...(level ? { level } : {}), ...(type ? { type } : {}) } }),
  takeToken: (sagaId: number, tokenId: number) => request<TokensOverview>(`${s(sagaId)}/tokens/${tokenId}`, { method: 'DELETE' }),
  spendToken: (sagaId: number, tokenId: number, body: { type?: string; name?: string } = {}) =>
    request<Resource>(`${s(sagaId)}/tokens/${tokenId}/spend`, { method: 'POST', body }),
  levelUp: (sagaId: number, body: { resource_ids?: number[]; group_id?: number; levels?: number }) =>
    request<TokensOverview>(`${s(sagaId)}/tokens/level-up`, { method: 'POST', body }),
  tokenReset: (sagaId: number, resourceId: number, level: number | null, newRolls = false) =>
    request<TokensOverview>(`${s(sagaId)}/tokens/characters/${resourceId}/reset`, { method: 'POST', body: { level, new_rolls: newRolls } }),
  tokenPoints: (sagaId: number, resourceId: number, slot: string, amount: number) =>
    request<TokensOverview>(`${s(sagaId)}/tokens/characters/${resourceId}/points`, { method: 'POST', body: { slot, amount } }),
  tokenClose: (sagaId: number, resourceId: number) =>
    request<TokensOverview>(`${s(sagaId)}/tokens/characters/${resourceId}/close`, { method: 'POST', body: {} }),
  /** Plan 106: the server rolls its score sets (kept on the character); the DM's, for one not saved yet. */
  rollScores: (sagaId: number, resourceId: number, method: string) =>
    request<Resource>(`${s(sagaId)}/tokens/characters/${resourceId}/roll`, { method: 'POST', body: { method } }),
  rollNewScores: (sagaId: number, method: string) =>
    request<NonNullable<CharacterBuild['rolls']>>(`${s(sagaId)}/build/roll`, { method: 'POST', body: { method } }),

  // Fog presets (the DM's: map Sets pick one)
  fogPresets: (sagaId: number) => request<FogPreset[]>(`${s(sagaId)}/fog-presets`),
  createFogPreset: (sagaId: number, body: { name?: string; look?: Partial<FogLook> | Record<string, unknown>; copy_of?: number }) =>
    request<FogPreset>(`${s(sagaId)}/fog-presets`, { method: 'POST', body }),
  updateFogPreset: (sagaId: number, id: number, body: { name?: string; changes?: Partial<FogLook> }) =>
    request<FogPreset>(`${s(sagaId)}/fog-presets/${id}`, { method: 'PATCH', body }),
  deleteFogPreset: (sagaId: number, id: number) => request(`${s(sagaId)}/fog-presets/${id}`, { method: 'DELETE' }),

  // Locations
  locationMap: (sagaId: number, locationId: number, layer?: string | null) =>
    request<LocationMap>(`${s(sagaId)}/locations/${locationId}/map${layer ? `?layer=${encodeURIComponent(layer)}` : ''}`),
  /** The map as the players see it (plan 52: the DM's download). */
  locationMapAsPlayers: (sagaId: number, locationId: number, layer?: string | null, fog = true) =>
    request<LocationMap>(`${s(sagaId)}/locations/${locationId}/map/players?fog=${fog}${layer ? `&layer=${encodeURIComponent(layer)}` : ''}`),
  /** A map command (images.set, grid.set, fog.paint, links.add, paths.save...): the same from every tool. */
  mapCommand: (sagaId: number, locationId: number, name: string, args: Record<string, unknown> = {}) =>
    request<LocationMap>(`${s(sagaId)}/locations/${locationId}/map/command`, { method: 'POST', body: { name, args } }),
  /** What the map painter offers (plan 47). */
  /** A map painting style (plan 48): no sign-in, cached. */
  paintPack: (style: string) => request<PaintPack>(`/api/map-painter/${encodeURIComponent(style)}`),
  /** The map painting styles (a folder each on the server). */
  paintStyles: () => request<{ styles: PaintStyleSummary[] }>('/api/map-painter'),
  // Lore: calendar, relationships, events, eras
  calendar: (sagaId: number) => request<CalendarView>(`${s(sagaId)}/calendar`),
  setCalendar: (sagaId: number, body: { preset: string } | Partial<Calendar>) =>
    request<CalendarView>(`${s(sagaId)}/calendar`, { method: 'PUT', body }),
  setStoryDate: (sagaId: number, date: number) => request<CalendarView>(`${s(sagaId)}/calendar/today`, { method: 'PUT', body: { date } }),
  relationshipTypes: (sagaId: number) => request<RelationshipType[]>(`${s(sagaId)}/relationship-types`),
  createRelationshipType: (sagaId: number, body: { group_id: number; label: string; inverse?: string; directed?: boolean }) =>
    request<RelationshipType>(`${s(sagaId)}/relationship-types`, { method: 'POST', body }),
  updateRelationshipType: (sagaId: number, id: number, body: { label?: string; inverse?: string; directed?: boolean }) =>
    request<RelationshipType>(`${s(sagaId)}/relationship-types/${id}`, { method: 'PATCH', body }),
  deleteRelationshipType: (sagaId: number, id: number) => request(`${s(sagaId)}/relationship-types/${id}`, { method: 'DELETE' }).then(() => true),
  relationships: (sagaId: number, filter: { resource_id?: number; group_id?: number; event_id?: number } = {}) => {
    const q = Object.entries(filter).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}`).join('&')
    return request<Relationship[]>(`${s(sagaId)}/relationships${q ? `?${q}` : ''}`)
  },
  relationship: (sagaId: number, id: number) => request<Relationship>(`${s(sagaId)}/relationships/${id}`),
  createRelationship: (sagaId: number, body: RelationshipBody) =>
    request<Relationship>(`${s(sagaId)}/relationships`, { method: 'POST', body }),
  updateRelationship: (sagaId: number, id: number, body: RelationshipBody) =>
    request<Relationship>(`${s(sagaId)}/relationships/${id}`, { method: 'PATCH', body }),
  deleteRelationship: (sagaId: number, id: number) => request(`${s(sagaId)}/relationships/${id}`, { method: 'DELETE' }).then(() => true),
  /** Command: reveal a relationship to a member group (a copy there). */
  revealRelationship: (sagaId: number, id: number, groupId: number) =>
    request<Relationship>(`${s(sagaId)}/relationships/${id}/reveal`, { method: 'POST', body: { group_id: groupId } }),
  /** The location map: links between the places on their maps, and what's part of what. */
  locationGraph: (sagaId: number) => request<GraphData>(`${s(sagaId)}/locations/graph`),
  relationshipGraph: (sagaId: number, query: GraphQuery) =>
    request<GraphData>(`${s(sagaId)}/relationships/graph`, { method: 'POST', body: query }),
  timeline: (sagaId: number) => request<Timeline>(`${s(sagaId)}/timeline`),
  event: (sagaId: number, id: number) => request<EventView>(`${s(sagaId)}/events/${id}`),
  addSubEvent: (sagaId: number, eventId: number, body: { resource_id: number; what: string; note?: string }) =>
    request<EventView>(`${s(sagaId)}/events/${eventId}/sub-events`, { method: 'POST', body }),
  updateSubEvent: (sagaId: number, id: number, body: { what?: string; note?: string; move?: number }) =>
    request<EventView>(`${s(sagaId)}/sub-events/${id}`, { method: 'PATCH', body }),
  deleteSubEvent: (sagaId: number, id: number) => request<EventView>(`${s(sagaId)}/sub-events/${id}`, { method: 'DELETE' }),
  eras: (sagaId: number) => request<Era[]>(`${s(sagaId)}/eras`),
  createEra: (sagaId: number, body: Partial<Era>) => request<Era>(`${s(sagaId)}/eras`, { method: 'POST', body }),
  updateEra: (sagaId: number, id: number, body: Partial<Era>) => request<Era>(`${s(sagaId)}/eras/${id}`, { method: 'PATCH', body }),
  deleteEra: (sagaId: number, id: number) => request(`${s(sagaId)}/eras/${id}`, { method: 'DELETE' }).then(() => true),

  // Folders (documents)
  folders: (sagaId: number, kind = 'document') => request<ResourceFolder[]>(`${s(sagaId)}/folders?kind=${kind}`),
  createFolder: (sagaId: number, name: string, kind = 'document') =>
    request<ResourceFolder>(`${s(sagaId)}/folders`, { method: 'POST', body: { name, kind } }),
  renameFolder: (sagaId: number, id: number, name: string) =>
    request<ResourceFolder>(`${s(sagaId)}/folders/${id}`, { method: 'PATCH', body: { name } }),
  /** Who sees what's in a folder: null inherits (each keeps its own), else it overrides theirs. */
  setFolderVisibility: (sagaId: number, id: number, visibility: Visibility | null) =>
    request<ResourceFolder>(`${s(sagaId)}/folders/${id}`, { method: 'PATCH', body: visibility ? { visibility } : { inherit: true } }),
  deleteFolder: (sagaId: number, id: number) => request(`${s(sagaId)}/folders/${id}`, { method: 'DELETE' }).then(() => true),
  /** Command: file resources in a folder (null: out of folders). */
  fileResources: (sagaId: number, folderId: number | null, resourceIds: number[]) =>
    request<{ moved: number }>(`${s(sagaId)}/folders/file`, { method: 'POST', body: { folder_id: folderId, resource_ids: resourceIds } }),
  tags: (sagaId: number, kind?: string) => request<string[]>(`${s(sagaId)}/tags${kind ? `?kind=${kind}` : ''}`),
  stages: (sagaId: number) => request<StageSummary[]>(`${s(sagaId)}/stages`),
  stage: (sagaId: number, stageId: number) => request<StageView>(`${s(sagaId)}/stages/${stageId}`),
  createStage: (sagaId: number, name: string) =>
    request<StageView>(`${s(sagaId)}/stages`, { method: 'POST', body: { name } }),
  renameStage: (sagaId: number, stageId: number, name: string) =>
    request<StageView>(`${s(sagaId)}/stages/${stageId}`, { method: 'PATCH', body: { name } }),
  /** The DM's player view (plan 59): a Stage as every player sees it, or as one player. */
  stageAsPlayers: (sagaId: number, stageId: number, memberId?: number | null) =>
    request<StageView>(`${s(sagaId)}/stages/${stageId}/as-players${memberId ? `?member_id=${memberId}` : ''}`),
  /** Pause the Stage or resume it (plan 58): while live and paused, players and viewers can't act on it. */
  pauseStage: (sagaId: number, stageId: number, paused: boolean) =>
    request<StageView>(`${s(sagaId)}/stages/${stageId}`, { method: 'PATCH', body: { paused } }),
  /** Switch a Stage's layout: canvas (a world to pan) or interface (Sets fixed to the screen). */
  /** EFX: the Stage's environment (null: none). */
  setStageEnvironment: (sagaId: number, stageId: number, environmentId: number | null) =>
    request<StageView>(`${s(sagaId)}/stages/${stageId}`, { method: 'PATCH', body: { environment_id: environmentId } }),
  efxCatalog: (sagaId: number) => request<EfxCatalog>(`${s(sagaId)}/efx/catalog`),
  /** Plan 92: the random environment's rows of choices. */
  randomMatrix: (sagaId: number) => request<{ rows: RandomRow[]; tags: { key: string; name: string }[] }>(`${s(sagaId)}/efx/random`),
  /** Plan 93: a description (said or typed) read into the matrix's choices and refinements. */
  describeRandom: (sagaId: number, body: { text: string; language: 'en' | 'pt'; previous?: Record<string, string> }) =>
    request<RandomDescription>(`${s(sagaId)}/efx/random/describe`, { method: 'POST', body }),
  /** Plan 92: the "Random" environment made (again) from one choice per row (plan 93: and refinements); with a Stage,
   *  it shows it. */
  randomEnvironment: (sagaId: number, body: { choices: Record<string, string>; tags?: string[]; stage_id?: number; seed?: number }) =>
    request<RandomEnvironmentResult>(`${s(sagaId)}/environments/random`, { method: 'POST', body }),
  /** A kind's environments: the Stages' (stage), world maps' (weather, plan 48), local maps' (local_weather, plan 87). */
  environments: (sagaId: number, kind: EnvironmentKind = 'stage') => request<Environment[]>(`${s(sagaId)}/environments?kind=${kind}`),
  createEnvironment: (sagaId: number, body: { name?: string; copy_of?: number; example?: string; kind?: EnvironmentKind; far?: unknown; near?: unknown; fore?: unknown }) =>
    request<Environment>(`${s(sagaId)}/environments`, { method: 'POST', body }),
  updateEnvironment: (sagaId: number, id: number, body: Partial<Pick<Environment, 'name' | 'far' | 'near' | 'fore'>>) =>
    request<Environment>(`${s(sagaId)}/environments/${id}`, { method: 'PATCH', body }),
  deleteEnvironment: (sagaId: number, id: number) => request<void>(`${s(sagaId)}/environments/${id}`, { method: 'DELETE' }),
  /** Plan 141: the Saga's action effects, the catalogue of layers, and what an effect can be attached to. */
  actionEffects: (sagaId: number) =>
    request<{ effects: ActionEffect[]; catalog: ActionEffectCatalog; targets: ActionEffectTargets }>(`${s(sagaId)}/action-effects`),
  createActionEffect: (sagaId: number, body: { name?: string; copy_of?: number; example?: string; seconds?: unknown; level?: unknown; layers?: unknown }) =>
    request<ActionEffect>(`${s(sagaId)}/action-effects`, { method: 'POST', body }),
  /** Returns every effect: another may have lost a target to this one. */
  updateActionEffect: (sagaId: number, id: number, body: Partial<Omit<ActionEffect, 'id'>>) =>
    request<ActionEffect[]>(`${s(sagaId)}/action-effects/${id}`, { method: 'PATCH', body }),
  deleteActionEffect: (sagaId: number, id: number) => request<void>(`${s(sagaId)}/action-effects/${id}`, { method: 'DELETE' }),
  /** The Stage's own controls on or off (EFX, Actions). */
  setStageControls: (sagaId: number, stageId: number, controls: { efx?: boolean; actions?: boolean; stages?: boolean }) =>
    request<StageView>(`${s(sagaId)}/stages/${stageId}`, { method: 'PATCH', body: { controls } }),
  setStageLayout: (sagaId: number, stageId: number, layout: StageLayout) =>
    request<StageView>(`${s(sagaId)}/stages/${stageId}`, { method: 'PATCH', body: { layout } }),
  /** Command: the Sets in this order, bottom layer to top. */
  orderLayers: (sagaId: number, stageId: number, setIds: number[]) =>
    request<StageView>(`${s(sagaId)}/stages/${stageId}/layers`, { method: 'PUT', body: { set_ids: setIds } }),
  duplicateStage: (sagaId: number, stageId: number) =>
    request<StageView>(`${s(sagaId)}/stages/${stageId}/duplicate`, { method: 'POST' }),
  deleteStage: (sagaId: number, stageId: number) => request(`${s(sagaId)}/stages/${stageId}`, { method: 'DELETE' }),
  addSet: (sagaId: number, stageId: number, type: string, name?: string) =>
    request<StageView>(`${s(sagaId)}/stages/${stageId}/sets`, { method: 'POST', body: { type, name } }),
  updateSet: (sagaId: number, setId: number, body: Record<string, unknown>) =>
    request<StageView>(`${s(sagaId)}/sets/${setId}`, { method: 'PATCH', body }),
  deleteSet: (sagaId: number, setId: number) => request<StageView>(`${s(sagaId)}/sets/${setId}`, { method: 'DELETE' }),
  /** Characters and/or groups (a one-time shortcut for their creatures); an Actors Scene puts them in one tab. */
  addActors: (sagaId: number, setId: number, body: { resource_ids?: number[]; group_ids?: number[]; tab_id?: number | null; take_id?: number | null; desk_id?: number | null; hidden?: boolean }) =>
    request<StageView>(`${s(sagaId)}/sets/${setId}/actors`, { method: 'POST', body: { hidden: true, ...body } }),
  /** A Set type's named command, e.g. ('turn', {action: 'next'}). */
  setCommand: (sagaId: number, setId: number, name: string, args: Record<string, unknown> = {}) =>
    request<StageView>(`${s(sagaId)}/sets/${setId}/command`, { method: 'POST', body: { name, args } }),
  /** A card's counter: an instance's own value, or the character's. */
  actorCounter: (sagaId: number, actorId: number, key: string, change: { delta?: number; current?: number }) =>
    request<StageView>(`${s(sagaId)}/actors/${actorId}/counter`, { method: 'POST', body: { key, ...change } }),
  actorValues: (sagaId: number, actorId: number, attributes: Record<string, unknown>) =>
    request<StageView>(`${s(sagaId)}/actors/${actorId}/values`, { method: 'PATCH', body: { attributes } }),
  deleteActor: (sagaId: number, actorId: number) =>
    request<StageView>(`${s(sagaId)}/actors/${actorId}`, { method: 'DELETE' }),
}
