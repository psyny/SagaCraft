import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../api'
import Segmented from '../components/Segmented'
import { Link } from 'react-router-dom'
import type { AttributeDef, BuildCheck, CharacterBuild, CharacterGroup, CharacterPictures, GuidanceTheme, Counter, ImageValue, PickedArchetype, TokenSource, Presentation, Resource, ResourceFolder, Ruleset, Visibility } from '../api/types'
import ComboTray from '../components/ComboTray'
import Token, { tokenColor } from '../components/Token'
import { SILHOUETTES } from '../stage/sets/actorsScene/Standee'
import ImageUploader from '../components/imageEditor/ImageUploader'
import Modal from '../components/Modal'
import Picture from '../components/Picture'
import ResourceIcon from '../components/ResourceIcon'
import ResourcePicker from '../components/ResourcePicker'
import MemberPicker from '../components/MemberPicker'
import TagsField from '../components/TagsField'
import VisibilityPicker from '../components/VisibilityPicker'
import type { UploadCategory } from '../api/types'
import ActionsPanel, { useResourceActions } from './ActionsPanel'
import { applyLevels, archetypeLabel, archetypesOf, archetypeVariables, levelChanges, levelSteps, shortValue, stepAt } from './archetypes'
import { useSaga } from './SagaContext'
import BuildTab, { ThemePane, type GuideStep } from './build/BuildTab'
import { themeOf, themesOf } from './build/guidance'
import FeaturesPanel from './build/FeaturesPanel'
import { buildOf, builtType } from './build/build'
import DateInput from './lore/DateInput'
import RelationshipsPanel from './lore/RelationshipsPanel'
import DocumentsPanel from './documents/DocumentsPanel'
import { resourcePath, sagaKinds } from './lore/relationships'

interface Props {
  resource?: Resource
  kind: string
  /** A new resource: the type it starts as (a character's also says if it's a player character; plan 40). */
  typeKey?: string
  /** Documents, items, locations: the folder a new one goes in. */
  folderId?: number | null
  onDone: (resource: Resource | null) => void
  /** Tabs (characters and items, in the full-screen editor): Admin, Identity, Variables, Inventory, Actions, Relationships,
   *  Documents (plan 88). */
  tabbed?: boolean
}

export type EditorTab = 'admin' | 'identity' | 'build' | 'features' | 'archetypes' | 'variables' | 'inventory' | 'actions' | 'relationships' | 'documents'

/** Pure: which tab a variable goes in. Identity: the name (required text) and pictures; Inventory: lists of items;
 * the members in control are the DM's (Admin); the rest are Variables. Nothing is hard-coded: it follows types. */
export function tabOf(attr: AttributeDef): EditorTab {
  if (attr.type === 'image' || (attr.type === 'text' && (attr.required || attr.key === 'name'))) return 'identity'
  if (attr.type === 'list' && attr.of?.kind === 'item') return 'inventory'
  if (attr.type === 'member_ref' && attr.controllers) return 'admin'
  return 'variables'
}

/**
 * A resource form built from the ruleset: no attribute is hard-coded here (any kind: characters, locations,
 * items). Characters pick their type (plan 40: what their category was; the DM can move one to another type),
 * whether they're instanceable, and their groups.
 * The DM tags any resource.
 */
export default function CharacterForm({ resource, kind, typeKey, folderId, onDone, tabbed = false }: Props) {
  const { sagaId, ruleset, saga, isAdmin, characterTypes } = useSaga()
  const types = ruleset.kinds[kind]?.types || {}
  const isCharacter = kind === 'character'
  const [pickedType, setPickedType] = useState<string>(resource?.type ?? (typeKey && types[typeKey] ? typeKey : Object.keys(types)[0]))
  // A character's type can change (the DM); another kind's is picked once
  const type = (isCharacter ? pickedType : resource?.type || pickedType) || Object.keys(types)[0]
  const typeDef = types[type] ?? types[Object.keys(types)[0]]
  const charType = isCharacter ? characterTypes.find((t) => t.key === type) : undefined
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    if (resource) return { ...resource.attributes }
    return Object.fromEntries(typeDef.attributes.map((a) => [a.key, a.default ?? null]))
  })
  // "All players" (viewers see what players see)
  const everyone = useMemo<Visibility>(
    () => ({ groups: saga.groups.filter((g) => g.key === 'players').map((g) => g.id), members: [] }),
    [saga.groups],
  )
  const [owners, setOwners] = useState<number[]>(resource?.owners ?? [])
  const [editors, setEditors] = useState<Visibility>(resource?.editors ?? { groups: [], members: [], owner: true })
  // Its folder, when the folder decides who sees what's in it
  const [folder, setFolder] = useState<ResourceFolder | null>(null)
  const folderOf = resource ? resource.folder_id : folderId
  useEffect(() => {
    if (!isAdmin || !folderOf || isCharacter) return
    api.folders(sagaId, kind).then((list) => setFolder(list.find((f) => f.id === folderOf) ?? null)).catch(() => undefined)
  }, [isAdmin, folderOf, isCharacter, sagaId, kind])
  const folderDecides = folder?.visibility ? folder : null
  // New player characters and locations are visible to the table; anything else starts hidden (nothing shown by accident)
  const [visibility, setVisibility] = useState<Visibility>(resource?.visibility || (charType?.player || kind === 'location' ? everyone : { groups: [], members: [] }))
  const [instanceable, setInstanceable] = useState(resource?.instanceable ?? Boolean(charType?.instanceable))
  const [groups, setGroups] = useState<CharacterGroup[]>([])
  const [groupIds, setGroupIds] = useState<number[] | null>(resource?.group_ids ?? null)
  useEffect(() => {
    if (!isAdmin || !isCharacter) return
    api.characterGroups(sagaId).then((list) => {
      setGroups(list)
      // New player characters start in the active player parties
      setGroupIds((ids) => ids ?? (charType?.player ? list.filter((g) => g.player_party && g.active).map((g) => g.id) : []))
    }).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sagaId, isAdmin, isCharacter])

  const pickCharacterType = (key: string) => {
    const next = characterTypes.find((t) => t.key === key)
    setPickedType(key)
    if (!resource && next) {
      setVisibility(next.player ? everyone : { groups: [], members: [] })
      setInstanceable(next.instanceable)
      setGroupIds(next.player ? groups.filter((g) => g.player_party && g.active).map((g) => g.id) : [])
    }
  }
  // The name players see (an alias, or no name): applies everywhere the character shows
  const [shown, setShown] = useState<Presentation>(resource?.presentation || { alias: null, hide_name: false })
  const [shownChanged, setShownChanged] = useState(false)
  const changeShown = (next: Presentation) => { setShown(next); setShownChanged(true) }
  // Plan 116: its height (cm), saved with how it's shown
  const [height, setHeight] = useState<number | null>(resource?.height ?? 170)
  const [heightChanged, setHeightChanged] = useState(false)
  const withHeight = isCharacter && height !== null && (heightChanged || !resource) ? { height } : {}
  // Plan 116: its pictures (portraits and standees, one of each in use; its token's order), saved the same way
  const [pictures, setPictures] = useState<CharacterPictures>(resource?.pictures ?? { portraits: [], portrait: null, standees: [], standee: 'man', token: ['portrait', 'standee', 'icon'] })
  const [picturesChanged, setPicturesChanged] = useState(false)
  const changePictures = (next: Partial<CharacterPictures>) => { setPictures((old) => ({ ...old, ...next })); setPicturesChanged(true) }
  const bare = (list: ImageValue[]) => list.map(({ url: _url, ...kept }) => kept)
  const withPictures = isCharacter && picturesChanged ? { pictures: { ...pictures, portraits: bare(pictures.portraits), standees: bare(pictures.standees) } } : {}
  const [active, setActive] = useState(resource?.active ?? true)
  // Its archetypes (the DM's): each at a level; their variables join its own (plan 33)
  const [archetypes, setArchetypes] = useState<PickedArchetype[]>(resource?.archetypes ?? [])
  const [archetypesChanged, setArchetypesChanged] = useState(false)
  // What Save does to its values (the server's rules, previewed): variables it gains at their level's value, ones whose
  // value changes between the saved level and the new one at the new level's (not those edited here)
  const savedArchetypes = resource?.archetypes ?? []
  const savedValues = resource?.attributes ?? {}
  const changeArchetypes = (next: PickedArchetype[]) => {
    setArchetypes(next)
    setArchetypesChanged(true)
    const preview = applyLevels(ruleset, savedArchetypes, next, savedValues)
    setValues((v) => ({ ...v, ...Object.fromEntries(archetypeVariables(ruleset, next).flatMap((g) => g.variables)
      .filter((a) => !changed.has(a.key)).map((a) => [a.key, preview[a.key] ?? v[a.key] ?? null])) }))
  }
  // Plan 100: its build (the choices its template opens), for who may build it: the DM, and its players (the server
  // sends them its build; they change it while a token from the DM has it open: plan 105). The server works it out
  // after every change; Save keeps it
  const mayBuild = isCharacter && builtType(ruleset, type) && (isAdmin || Boolean(resource && resource.build !== undefined))
  // What the DM's token opened on it (creating, a level-up, a reset); a player's choices are locked without one
  const session = resource?.build?.open ?? null
  const locked = !isAdmin && !session
  const [build, setBuild] = useState<CharacterBuild>(() => buildOf(resource?.build))
  const [buildChanged, setBuildChanged] = useState(false)
  const [check, setCheck] = useState<BuildCheck | null>(null)
  const [checkError, setCheckError] = useState('')
  const changeBuild = (next: CharacterBuild) => { setBuild(next); setBuildChanged(true) }
  useEffect(() => {
    if (!mayBuild) return
    let live = true
    const asked = window.setTimeout(() => {
      (resource ? api.checkBuild(sagaId, resource.id, build) : api.checkNewBuild(sagaId, type, build))
        .then((result) => {
          if (!live) return
          setCheck(result)
          setCheckError('')
          // The archetypes it works out to: their variables show in Variables, at their level's values
          setArchetypes(result.archetypes)
          const preview = applyLevels(ruleset, savedArchetypes, result.archetypes, savedValues)
          setValues((v) => ({ ...v, ...Object.fromEntries(archetypeVariables(ruleset, result.archetypes).flatMap((g) => g.variables)
            .filter((a) => !changed.has(a.key) && !(a.key in v)).map((a) => [a.key, preview[a.key] ?? null])) }))
        })
        .catch((e: Error) => { if (live) setCheckError(e.message) })
    }, 120)
    return () => { live = false; window.clearTimeout(asked) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mayBuild, build, type, sagaId, resource?.id])
  const fromArchetypes = isCharacter ? archetypeVariables(ruleset, archetypes) : []
  // Its players in control (not the DM): who they share it with
  const [sharing, setSharing] = useState<Visibility | null>(resource?.sharing ?? null)
  const [sharingChanged, setSharingChanged] = useState(false)
  // Its players (and whoever can edit it) style the token and hide the name; the DM does everything
  const controls = !isAdmin && resource?.presentation !== undefined
  // A new one opens on Admin (its type, groups, who sees it: decided first); one being edited on Identity
  const [tab, setTab] = useState<EditorTab>(resource ? 'identity' : 'admin')
  // Guided or the tabs: players build in Guided while a token has their character open, else see their Sheet; the DM
  // gets Guided for player characters and Advanced for the rest, until they pick (remembered per kind of character)
  const viewKey = `sagacraft.editorView.${charType?.player ? 'player' : 'other'}`
  const [view, setView] = useState<'guided' | 'tabs'>(() => (isAdmin
    ? ((localStorage.getItem(viewKey) as 'guided' | 'tabs' | null) ?? (charType?.player ? 'guided' : 'tabs'))
    : resource?.build?.open ? 'guided' : 'tabs'))
  const pickView = (next: 'guided' | 'tabs') => { setView(next); if (isAdmin) localStorage.setItem(viewKey, next) }
  const [changed, setChanged] = useState<Set<string>>(new Set())
  const [tags, setTags] = useState<string[]>(resource?.tags ?? [])
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([])
  useEffect(() => {
    if (isAdmin) api.tags(sagaId, kind).then(setTagSuggestions).catch(() => undefined)
  }, [isAdmin, sagaId, kind])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const canEdit = (key: string) => !resource || resource.editable.includes(key) || (isAdmin && fromArchetypes.some((g) => g.variables.some((a) => a.key === key)))
  // The Saga template's actions on it (a short rest), and its party's
  const actions = useResourceActions(sagaId, tabbed && resource && (isCharacter || kind === 'item') ? resource.id : null)
  // An action ran: its values changed on the server (keep what's being edited here)
  const refreshValues = () => {
    if (!resource) return
    api.resource(sagaId, resource.id).then((fresh) => setValues((v) => ({
      ...v, ...Object.fromEntries(Object.entries(fresh.attributes).filter(([k]) => !changed.has(k))),
    }))).catch(() => undefined)
  }

  // Another type for a new resource: its own values, with their defaults
  useEffect(() => {
    if (resource || !typeDef) return
    setValues((v) => ({ ...Object.fromEntries(typeDef.attributes.map((a) => [a.key, a.default ?? null])), ...Object.fromEntries(
      Object.entries(v).filter(([k, val]) => typeDef.attributes.some((a) => a.key === k) && val !== null && val !== undefined)) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type])

  const set = (key: string, value: unknown) => {
    setValues((v) => ({ ...v, [key]: value }))
    setChanged((c) => new Set(c).add(key))
  }

  // Plan 106: the server rolls its score sets (kept on the character; the DM's for one not saved yet go with Save)
  const rollScores = async (method: string) => {
    if (resource) {
      const rolled = (await api.rollScores(sagaId, resource.id, method)).build
      setBuild((b) => ({ ...b, rolls: rolled?.rolls, scores: rolled?.scores ?? null }))
    } else {
      const rolls = await api.rollNewScores(sagaId, method)
      setBuild((b) => ({ ...b, rolls, scores: { method, values: {}, ...(rolls.sets.length === 1 ? { set: 0 } : {}) } }))
    }
    setBuildChanged(true)
  }
  // Plan 109: a theme's plan taken in one go: the server takes everything of it the rules allow now
  const [filling, setFilling] = useState(false)
  const fillPlan = (theme: GuidanceTheme) => {
    setFilling(true)
    ;(resource ? api.checkBuild(sagaId, resource.id, build, theme.key) : api.checkNewBuild(sagaId, type, build, theme.key))
      .then((worked) => changeBuild({ ...build, ...buildOf(worked.build), ...(build.rolls ? { rolls: build.rolls } : {}) }))
      .catch((e: Error) => setCheckError(e.message))
      .finally(() => setFilling(false))
  }
  // Its players roll once per token (while creating, or reset); the DM any time
  const mayRoll = isAdmin || (Boolean(resource) && (session === 'create' || session === 'reset') && !build.rolls)

  const save = async (done = false) => {
    setBusy(true)
    setError('')
    try {
      const attributes = Object.fromEntries(
        [...typeDef.attributes, ...fromArchetypes.flatMap((g) => g.variables)]
          // (a built character's archetype variables are the server's to work out: only those typed here go)
          .filter((a) => a.type !== 'pages' && a.type !== 'calculated'
            && (resource || (mayBuild && a.archetype) ? changed.has(a.key) : values[a.key] !== null && values[a.key] !== undefined))
          .map((a) => [a.key, values[a.key]]),
      )
      const character = isCharacter && isAdmin
        ? { ...(resource && type !== resource.type ? { type } : {}), instanceable: !charType?.player && instanceable, editors, active,
          ...(groupIds ? { group_ids: groupIds } : {}),
          ...(mayBuild ? (buildChanged ? { build } : {}) : archetypesChanged || (!resource && archetypes.length) ? { archetypes } : {}) }
        : isAdmin ? { owners } : {}
      const own = controls ? {
        ...(shownChanged || heightChanged || picturesChanged ? { presentation: { ...(shownChanged ? { hide_name: shown.hide_name } : {}), ...withHeight, ...withPictures } as Presentation } : {}),
        ...(sharingChanged && sharing ? { visibility: sharing } : {}),
      } : {}
      // A player building their own character (a token from the DM opened it); Done locks its choices
      const built = !isAdmin && mayBuild && !locked && (buildChanged || done) ? { build, ...(done ? { done } : {}) } : {}
      const saved = resource
        ? await api.updateResource(sagaId, resource.id, { attributes, ...(isAdmin ? { visibility, presentation: { ...shown, ...withHeight, ...withPictures }, tags, ...character } : { ...own, ...built }) })
        : await api.createResource(sagaId, { kind, type, attributes, visibility, presentation: { ...shown, ...withHeight, ...withPictures }, tags, ...(folderId ? { folder_id: folderId } : {}), ...character })
      onDone(saved)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!resource || !window.confirm(`Delete ${resource.name}? It also leaves every Stage.`)) return
    await api.deleteResource(sagaId, resource.id)
    onDone(null)
  }

  const thing = (typeDef as { name?: string }).name?.toLowerCase() ?? kind
  const field = (attr: AttributeDef) => (attr.key in values || !resource ? (
    <AttributeField key={attr.key} attr={attr} kind={kind} self={resource?.id} value={values[attr.key]} disabled={!canEdit(attr.key)}
      onChange={(v) => set(attr.key, v)} onMain={(img) => {
        // A gallery picture becomes the main picture (the gallery keeps the old one)
        const main = typeDef.attributes.find((a) => a.type === 'image' && !a.many && a.category !== 'icon')
        if (main) set(main.key, img)
      }} />
  ) : null)
  const fieldsIn = (t: EditorTab) => typeDef.attributes.filter((a) => tabOf(a) === t)

  // -- the DM's settings ---------------------------------------------------------------------------------
  const typeField = isCharacter && isAdmin && characterTypes.length > 1 ? (
    <div className="field">
      <span className="field-label">Type</span>
      <div className="segmented">
        {characterTypes.map((t) => (
          <button key={t.key} type="button" className={type === t.key ? 'on' : ''} onClick={() => pickCharacterType(t.key)}>{t.name}</button>
        ))}
      </div>
      {resource && type !== resource.type && <span className="muted small">Moved to {charType?.name} when saved: its values stay (variables it doesn't have, unseen).</span>}
    </div>
  ) : !isCharacter && !resource && Object.keys(types).length > 1 ? (
    <div className="field">
      <span className="field-label">Type</span>
      <div className="chips">
        {Object.entries(types).map(([key, t]) => (
          <button key={key} type="button" className={`chip ${type === key ? 'on' : ''}`} onClick={() => setPickedType(key)}>{t.name}</button>
        ))}
      </div>
    </div>
  ) : null
  const activeField = isCharacter && isAdmin ? (
    <label className="check">
      <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
      Active <span className="muted small">an inactive character (resting, retired) stays off Actor Sets and out of what happens to its groups</span>
    </label>
  ) : null
  const instanceField = isCharacter && isAdmin && !charType?.player ? (
    <label className="check">
      <input type="checkbox" checked={instanceable} onChange={(e) => setInstanceable(e.target.checked)} />
      Instanceable <span className="muted small">each time it's put on a Stage, a new instance with its own values (Goblin 1, Goblin 2…)</span>
    </label>
  ) : null
  const groupsField = isCharacter && isAdmin && groups.length > 0 ? (
    <div className="field">
      <span className="field-label">Groups</span>
      <ComboTray title="Groups" emptyLabel="No group" value={(groupIds ?? []).map(String)} onChange={(next) => setGroupIds(next.map(Number))}
        sections={[{ title: 'Groups', options: groups.map((g) => ({ id: String(g.id), label: `${g.favorite ? '★ ' : ''}${g.name}`, hint: g.player_party ? 'party' : undefined })) }]} />
    </div>
  ) : null
  const tagsField = isAdmin ? <TagsField value={tags} suggestions={tagSuggestions} onChange={setTags} /> : null
  const ownerField = isAdmin && !isCharacter ? (
    <div className="field">
      <span className="field-label">Owner</span>
      <MemberPicker title={`Who owns this ${thing}`} value={owners} members={saga.members} onChange={setOwners} />
      <span className="muted small">"Owner" in who can see (here or on its folder) shows it to them.</span>
    </div>
  ) : null
  const seeField = isAdmin ? (
    <div className="field">
      <span className="field-label">Who can see this {thing}</span>
      {folderDecides ? (
        <>
          <VisibilityPicker value={folderDecides.visibility ?? null} groups={saga.groups} members={saga.members} owner disabled onChange={() => undefined} />
          <span className="muted small">Set by the folder <strong>{folderDecides.name}</strong> (its ⚙). Out of the folder, its own choice applies again.</span>
        </>
      ) : (
        <VisibilityPicker title={`Who can see this ${thing}`} value={visibility} groups={saga.groups} members={saga.members} owner={!isCharacter} onChange={setVisibility} />
      )}
      {isCharacter && <span className="muted small">Admins always see everything. Players in control and whoever can edit it always see their character.</span>}
    </div>
  ) : null
  const editField = isAdmin && isCharacter ? (
    <div className="field">
      <span className="field-label">Who can edit this {thing}</span>
      <VisibilityPicker title={`Who can edit this ${thing}`} value={editors} groups={saga.groups} members={saga.members} owner editing
        emptyLabel="Only the DM" onChange={setEditors} />
      <span className="muted small">They change what the Saga template opens to "its players" (HP, inventory…). "Owner": its players in control.</span>
    </div>
  ) : null
  const aliasField = isAdmin ? (
    <div className="field">
      <span className="field-label">Name players see</span>
      <input placeholder={(values.name as string) || 'The real name'} value={shown.alias || ''} disabled={shown.hide_name}
        onChange={(e) => changeShown({ ...shown, alias: e.target.value || null })} />
      <span className="muted small">Everywhere: Stages, sheets and lists. Players in control see the real name.</span>
    </div>
  ) : null

  // -- identity: what its players style too ---------------------------------------------------------------
  const hideField = isAdmin || controls ? (
    <label className="check">
      <input type="checkbox" checked={shown.hide_name} onChange={(e) => changeShown({ ...shown, hide_name: e.target.checked })} /> Hide the name (other players see ???)
    </label>
  ) : null
  const iconAttr = typeDef.attributes.find((a) => a.type === 'image' && !a.many && a.category === 'icon')
  const pictureAttr = typeDef.attributes.find((a) => a.type === 'image' && !a.many && a.category !== 'icon')
  // Its token's picture: the first its order has (a character); else its icon, else its picture's face
  const inUse = (kind: 'portrait' | 'standee') => pictures[`${kind}s`].find((p) => p.file_id === pictures[kind]) ?? null
  const ownIcon = ((iconAttr && values[iconAttr.key]) || null) as ImageValue | null
  const tokenSource = isCharacter ? pictures.token.find((source) => (source === 'icon' ? ownIcon : inUse(source))) : undefined
  const tokenIcon = isCharacter
    ? (tokenSource === 'icon' ? ownIcon && { ...ownIcon, face: null } : tokenSource ? inUse(tokenSource) : null)
    : ((ownIcon || (pictureAttr && values[pictureAttr.key]) || null) as ImageValue | null)
  const picturesEditable = isAdmin || controls || !resource
  const heightField = isCharacter ? (
    <label>Height (cm)
      <input type="number" min={1} max={10000} step={1} value={height ?? ''} disabled={!(isAdmin || controls || !resource)}
        title="How tall it stands on a Stage (an Actors Scene's Standee layout)"
        onChange={(e) => { setHeight(e.target.value === '' ? null : Math.max(1, Math.min(10000, Number(e.target.value)))); setHeightChanged(true) }} />
    </label>
  ) : null
  const controllerIds = (typeDef.attributes.filter((a) => a.controllers).flatMap((a) => (values[a.key] as number[] | null) || []))
  const tokenField = isCharacter && (isAdmin || controls || !resource) ? (
    <div className="field">
      <span className="field-label">Token</span>
      <div className="token-field">
        <Token id={`edit-${resource?.id ?? 'new'}`} icon={tokenIcon} name={(values.name as string) || null}
          color={tokenColor(controllerIds, saga.members)} size={88} />
        <div className="token-styles">
          <TokenOrder value={pictures.token} used={tokenSource} onChange={(token) => changePictures({ token })} />
          <span className="muted small">How it shows on maps, in lists and pickers: the first of these pictures it has, in a border of its player's
            colour (several players: white; none: black). Its border style and the values on and around it come from its display template
            (Saga → Display templates → Token).</span>
        </div>
      </div>
    </div>
  ) : null
  const shareField = controls && isCharacter && sharing ? (
    <div className="field">
      <span className="field-label">Who else can see it</span>
      <VisibilityPicker title={`Who can see ${(values.name as string) || 'your character'}`} value={sharing} playersOnly
        groups={saga.groups} members={saga.members.filter((m) => m.id !== saga.me.member_id)} emptyLabel="Only its players (and the DM)"
        onChange={(v) => { setSharing(v); setSharingChanged(true) }} />
    </div>
  ) : null

  const building = !isAdmin && Boolean(session) && mayBuild // a player, with what a token opened
  const doneButton = (
    <button className="primary" onClick={() => save(true)} disabled={busy || !check || !check.legal || check.issues.length > 0}
      title={check?.issues.length ? `Still to do: ${check.issues[0].text}` : 'Its choices are locked until the DM gives another token'}>Done</button>
  )
  const saveButton = <button className="primary" onClick={() => save()} disabled={busy}>{resource ? 'Save' : 'Create'}</button>
  // The guided editor walks its steps from here: Back and Next, and on the last step what ends it (Done, Save)
  const [walkSlot, setWalkSlot] = useState<HTMLElement | null>(null)
  const footerOf = (walk: boolean): ReactNode => (
    <>
      {error && <div className="error">{error}</div>}
      <div className="button-row end editor-footer">
        {resource && isAdmin && <button className="danger ghost" onClick={remove}>Delete</button>}
        {building && <button onClick={() => save()} disabled={busy} title="Keeps what you chose so far: finish later">Save for later</button>}
        {walk ? <>{!building && <button onClick={() => save()} disabled={busy}>{resource ? 'Save' : 'Create'}</button>}<span className="editor-walk" ref={setWalkSlot} /></>
          : building ? doneButton : saveButton}
      </div>
    </>
  )
  const footer = footerOf(false)

  if (!tabbed) {
    return (
      <div className="form">
        {typeField}
        {typeDef.attributes.map(field)}
        {activeField}{instanceField}{groupsField}{tagsField}{ownerField}{seeField}{editField}
        {aliasField}{hideField}
        {footer}
      </div>
    )
  }

  const inventory = fieldsIn('inventory')
  const hasArchetypes = isCharacter && !mayBuild && (ruleset.archetypes || []).length > 0 && (isAdmin || archetypes.length > 0)
  // What its archetypes say it can do (their rules text), when they have any
  const hasFeatures = isCharacter && archetypes.some((p) => (ruleset.archetypes || []).some((a) => a.key === p.key && (a.text || a.features?.length)))
  const archetypeFields = fromArchetypes.filter((g) => g.variables.some((a) => tabOf(a) === 'variables'))
  // Plan 105: two views of a character that's built. Guided: one step after another (its choices, its name and
  // pictures, a review), no raw values; players always build there. The rest (the DM's Advanced: every tab; a
  // player's Sheet: their values, inventory, actions) is the tabs
  const guidedView = mayBuild && view === 'guided'
  const adminGroups = (
    <div className="editor-columns">
      <section className="editor-group">
        <h3>Kind</h3>
        {typeField}{activeField}{instanceField}{groupsField}{tagsField}
      </section>
      <section className="editor-group">
        <h3>Who</h3>
        {fieldsIn('admin').map(field)}{ownerField}{editField}{seeField}
      </section>
      {aliasField && <section className="editor-group"><h3>Its name for players</h3>{aliasField}</section>}
    </div>
  )
  const identityGroups = (
    <div className="editor-columns">
      <section className="editor-group">
        <h3>Name</h3>
        {/* The height goes right under the name */}
        {fieldsIn('identity').filter((a) => a.type !== 'image').flatMap((a, i) => [field(a), i === 0 ? <div key="~height">{heightField}</div> : null])}
        {hideField}
        {shareField}
      </section>
      <section className="editor-group">
        <h3>Pictures</h3>
        {isCharacter && (
          <>
            <PictureList label="Portrait pictures" hint="On cards, sheets and lists: the one in use. None: its standee picture in use." pictures={pictures.portraits} inUse={pictures.portrait}
              disabled={!picturesEditable} newFace={{ x: 0.5, y: 0.35, size: 0.6 }}
              onChange={(portraits, portrait) => changePictures({ portraits, portrait: portrait as number | null })} />
            <PictureList label="Standee pictures" hint="Standing on a Stage (an Actors Scene's Standee layout): the one in use, a silhouette or a picture of its own (the whole figure on a transparent background)."
              pictures={pictures.standees} inUse={pictures.standee} builtIn={STANDEE_SILHOUETTES}
              disabled={!picturesEditable} newFace={{ x: 0.5, y: 0.12, size: 0.35 }}
              onChange={(standees, standee) => changePictures({ standees, standee: (standee ?? 'man') as CharacterPictures['standee'] })} />
          </>
        )}
        {/* A character's portraits are the list above: its main picture and its other pictures aren't asked again */}
        {fieldsIn('identity').filter((a) => a.type === 'image' && !(isCharacter && a.category !== 'icon')).map(field)}
        {tokenField}
      </section>
    </div>
  )
  const viewSwitch = mayBuild ? (
    <div className="segmented editor-view" role="group" aria-label="How to edit it">
      <button type="button" className={guidedView ? 'on' : ''} onClick={() => pickView('guided')}>{isAdmin ? 'Guided' : 'Build'}</button>
      <button type="button" className={guidedView ? '' : 'on'} onClick={() => pickView('tabs')}>{isAdmin ? 'Advanced' : 'Sheet'}</button>
    </div>
  ) : null
  if (guidedView) {
    const named = Boolean(String(values.name ?? '').trim())
    const level = check?.session?.level ?? null
    const top = check?.session?.allowed ?? null
    const byKey = archetypesOf(ruleset)
    const note = locked ? <p className="build-note small">Its choices are locked. They open with a token from the DM: a level-up, or a reset.</p>
      : session ? <p className="build-note open small">{session === 'create' ? 'A new character' : session === 'level' ? 'Level up' : 'Reset: built again from the start'}
        {top !== null ? `: build it to level ${top}${level !== null && level < top ? ` (now ${level})` : ''}.` : '.'}
        {session === 'level' ? ' What it chose before stays.' : ''}</p> : null
    const steps: GuideStep[] = [
      { key: '~review', name: 'Review', state: check && check.legal && !check.issues.length ? 'done' : 'todo', body: (
        <div className="build-review">
          <h3>{String(values.name ?? '') || 'Unnamed'}{level !== null ? ` · level ${level}` : ''}</h3>
          {check && check.issues.length > 0 && (
            <ul className="build-review-issues">{check.issues.map((i, n) => <li key={n} className={i.level}>{i.text}</li>)}</ul>
          )}
          {check && !check.issues.length && <p className="build-summary done">Complete: nothing left to choose.{!isAdmin && session ? ' Press Done to lock it in.' : ''}</p>}
          {build.manual.length > 0 && (
            <p className="muted small">Given by the DM: {build.manual.map((p) => `${byKey.get(p.key)?.name ?? p.key}${p.level > 1 ? ` ${p.level}` : ''}`).join(', ')}.</p>
          )}
          <FeaturesPanel ruleset={ruleset} archetypes={archetypes} />
        </div>
      ) },
    ]
    return (
      <div className="form resource-editor">
        {viewSwitch}
        <div className="editor-body">
          <BuildTab ruleset={ruleset} build={build} check={check} error={checkError} byHand={false} disabled={locked} onChange={changeBuild}
            onRoll={mayRoll ? rollScores : undefined} guided scoresLocked={!isAdmin && session === 'level'} note={note}
            walkSlot={walkSlot} gated={building} admin={isAdmin} finish={building ? doneButton : null}
            before={[
              { key: '~identity', name: 'Name and pictures', state: named ? 'done' as const : 'todo' as const, hint: named ? undefined : 'to set', body: identityGroups },
              ...(isAdmin ? [{ key: '~admin', name: 'Who and where', state: 'done' as const, body: adminGroups }] : []),
              ...(themesOf(ruleset).length ? [{ key: '~theme', name: 'Theme', state: 'done' as const, hint: themeOf(ruleset, build)?.name ?? 'optional',
                body: <ThemePane ruleset={ruleset} build={build} check={check} disabled={locked || filling} onChange={changeBuild} onFill={locked ? undefined : fillPlan} /> }] : []),
            ]} after={steps} />
        </div>
        {footerOf(true)}
      </div>
    )
  }
  const tabs: [EditorTab, string][] = [
    ...(isAdmin ? [['admin', 'Admin'] as [EditorTab, string]] : []),
    ['identity', 'Identity'],
    ...(mayBuild && isAdmin ? [['build', 'Build'] as [EditorTab, string]] : []),
    ...(hasFeatures ? [['features', 'Features'] as [EditorTab, string]] : []),
    ...(hasArchetypes ? [['archetypes', 'Archetypes'] as [EditorTab, string]] : []),
    ...(fieldsIn('variables').length || archetypeFields.length ? [['variables', 'Variables'] as [EditorTab, string]] : []),
    ...(inventory.length && resource ? [['inventory', 'Inventory'] as [EditorTab, string]] : []),
    ...(actions.any && resource ? [['actions', 'Actions'] as [EditorTab, string]] : []),
    ...(resource ? [['relationships', 'Relationships'] as [EditorTab, string]] : []),
    // Plan 88: the documents about it, and citing it
    ...(resource && (kind === 'character' || kind === 'item') ? [['documents', 'Documents'] as [EditorTab, string]] : []),
  ]
  const shownTab = tabs.some(([t]) => t === tab) ? tab : 'identity'
  return (
    <div className="form resource-editor">
      {viewSwitch}
      <div className="tool-tabs section-tabs editor-tabs" role="tablist">
        {tabs.map(([t, label]) => (
          <button key={t} role="tab" aria-selected={shownTab === t} className={`tool-tab ${shownTab === t ? 'on' : ''}`} onClick={() => setTab(t)}>{label}</button>
        ))}
      </div>
      <div className="editor-body">
        {shownTab === 'admin' && adminGroups}
        {shownTab === 'identity' && identityGroups}
        {shownTab === 'build' && (
          <BuildTab ruleset={ruleset} build={build} check={check} error={checkError} byHand={isAdmin} onChange={changeBuild} onRoll={mayRoll ? rollScores : undefined} />
        )}
        {shownTab === 'features' && <FeaturesPanel ruleset={ruleset} archetypes={archetypes} />}
        {shownTab === 'archetypes' && (
          <ArchetypesField ruleset={ruleset} value={archetypes} disabled={!isAdmin} onChange={changeArchetypes}
            changes={archetypesChanged ? levelChanges(ruleset, savedArchetypes, archetypes, savedValues).filter((c) => !changed.has(c.key)) : []} />
        )}
        {shownTab === 'variables' && (
          <div className="editor-columns">
            {fieldsIn('variables').length > 0 && <section className="editor-group">{fieldsIn('variables').map(field)}</section>}
            {archetypeFields.map((g) => (
              <section key={g.archetype.key} className="editor-group">
                <h3>{archetypeLabel(g.archetype, g.level)}</h3>
                {g.variables.filter((a) => tabOf(a) === 'variables').map((a) => (
                  <div key={a.key} className="archetype-variable">
                    {field(a)}
                    {(a.by_level?.length ?? 0) > 0 && (
                      <span className="muted small by-level-note" title="The value it takes at each level where it changes (a counter: its max); lit: where it is now">
                        By level:{' '}
                        {levelSteps(a).map((step, i, steps) => (
                          <Fragment key={step.level}>
                            {i > 0 && ' · '}
                            <span className={i === stepAt(steps, g.level) ? 'now' : undefined}>{step.level}: {shortValue(step.value)}</span>
                          </Fragment>
                        ))}
                      </span>
                    )}
                  </div>
                ))}
              </section>
            ))}
          </div>
        )}
        {shownTab === 'inventory' && resource && inventory.map((attr) => (
          <InventoryField key={attr.key} attr={attr} owner={resource} value={values[attr.key]} disabled={!canEdit(attr.key)}
            canUse={isAdmin || canEdit(attr.key)} onChange={(v) => set(attr.key, v)} />
        ))}
        {shownTab === 'relationships' && resource && (
          <div className="editor-columns">
            <section className="editor-group editor-relationships">
              <h3>Relationships</h3>
              <RelationshipsPanel subject={{ id: resource.id, name: resource.name, kind }} />
            </section>
          </div>
        )}
        {shownTab === 'documents' && resource && (
          <div className="editor-columns">
            <section className="editor-group editor-documents">
              <h3>Documents</h3>
              <DocumentsPanel subject={{ id: resource.id, name: resource.name, kind }} />
            </section>
          </div>
        )}
        {shownTab === 'actions' && resource && (
          <div className="editor-columns">
            <section className="editor-group">
              <h3>Actions</h3>
              <p className="muted small">The Saga template's actions: each runs at once (all its changes, or none), not with Save.</p>
              <ActionsPanel resourceId={resource.id} data={actions.data} onRan={refreshValues} />
            </section>
          </div>
        )}
      </div>
      {footer}
    </div>
  )
}

/** A character's inventory: its items (with what's left to use), use one, add and remove (who may change it). */
/** A character's archetypes, by category: each with its level (1 to its levels), removed with ✕; added from its
 *  category's others. Read-only for players. */
function ArchetypesField({ ruleset, value, disabled, onChange, changes }: {
  ruleset: Ruleset; value: PickedArchetype[]; disabled: boolean; onChange: (next: PickedArchetype[]) => void
  /** What Save will change in its values (gained variables, changes by level). */
  changes: { archetype: string; variable: string; from: unknown; to: unknown }[]
}) {
  const byKey = archetypesOf(ruleset)
  const set = (key: string, level: number) => onChange(value.map((p) => (p.key === key ? { ...p, level } : p)))
  return (
    <div className="editor-columns archetypes-field">
      {(ruleset.archetype_categories || []).map((category) => {
        const mine = value.filter((p) => byKey.get(p.key)?.category === category.key)
        const others = (ruleset.archetypes || []).filter((a) => a.category === category.key && !value.some((p) => p.key === a.key))
        if (disabled && !mine.length) return null
        return (
          <section key={category.key} className="editor-group">
            <h3>{category.name}</h3>
            {!mine.length && <p className="muted small">None.</p>}
            {mine.map((p) => {
              const a = byKey.get(p.key)!
              return (
                <div key={p.key} className="archetype-row">
                  <div className="archetype-name">
                    <strong>{a.name}</strong>
                    {a.description && <span className="muted small">{a.description}</span>}
                  </div>
                  {a.max_level > 1 && (
                    <label className="inline small">Level
                      <input type="number" min={1} max={a.max_level} value={p.level} disabled={disabled} aria-label={`${a.name}: level`}
                        onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= a.max_level) set(p.key, n) }} />
                      <span className="muted small">of {a.max_level}</span>
                    </label>
                  )}
                  {!disabled && <button type="button" className="small ghost" aria-label={`Take ${a.name} off`} onClick={() => onChange(value.filter((x) => x.key !== p.key))}>✕</button>}
                </div>
              )
            })}
            {!disabled && others.length > 0 && (
              <select value="" aria-label={`Add a ${category.name}`} onChange={(e) => e.target.value && onChange([...value, { key: e.target.value, level: 1 }])}>
                <option value="">＋ Add a {category.name.toLowerCase()}…</option>
                {others.map((a) => <option key={a.key} value={a.key}>{a.name}</option>)}
              </select>
            )}
          </section>
        )
      })}
      {changes.length > 0 && (
        <section className="editor-group archetype-changes">
          <h3>On Save</h3>
          <ul>
            {changes.map((c) => (
              <li key={`${c.archetype}-${c.variable}`}>
                <strong>{c.variable}</strong> <span className="muted small">({c.archetype})</span>: {c.from === undefined || c.from === null ? 'new, ' : `${shortValue(c.from)} → `}
                <strong>{shortValue(c.to)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!disabled && <p className="muted small archetypes-note">Each archetype adds its variables up to its level (in Variables); a variable that
        changes by level takes its new level's value (a counter: its max; what's spent stays spent). Saved with Save.</p>}
    </div>
  )
}

function InventoryField({ attr, owner, value, disabled, canUse, onChange }: {
  attr: AttributeDef; owner: Resource; value: unknown; disabled: boolean; canUse: boolean; onChange: (v: unknown) => void
}) {
  const { sagaId, ruleset } = useSaga()
  const [picking, setPicking] = useState(false)
  const [items, setItems] = useState<Resource[]>([])
  const [error, setError] = useState('')
  const ids = useMemo(() => (Array.isArray(value) ? (value as number[]) : []), [value])
  useEffect(() => {
    if (!ids.length) return setItems([])
    api.resources(sagaId, 'item').then((all) => setItems(all.filter((r) => ids.includes(r.id)))).catch(() => undefined)
  }, [sagaId, ids])
  const byId = new Map(items.map((r) => [r.id, r]))
  const counterOf = (item: Resource) => {
    const attrs = ruleset.kinds.item?.types[item.type]?.attributes || []
    const c = attrs.find((a) => a.type === 'counter' && item.attributes[a.key] !== undefined)
    return c ? { name: c.name, value: item.attributes[c.key] as Counter } : null
  }
  const use = async (item: Resource) => {
    setError('')
    try {
      const next = await api.useItem(sagaId, owner.id, item.id)
      setItems((list) => list.map((r) => (r.id === next.id ? next : r)))
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <section className="editor-group inventory">
      <h3>{attr.name} <span className="muted">{ids.length}</span></h3>
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      {ids.length === 0 && <p className="muted">Nothing yet.</p>}
      <ul className="inventory-list">
        {ids.map((id, i) => {
          const item = byId.get(id)
          const counter = item ? counterOf(item) : null
          const path = item ? resourcePath(sagaId, 'item', item.id) : null
          return (
            <li key={`${id}-${i}`} className="inventory-row">
              {item ? <ResourceIcon resource={item} className="inventory-icon round" /> : <span className="inventory-icon" />}
              <span className="inventory-name">
                {item && path ? <Link to={path}>{item.name}</Link> : <span className="muted">{item ? item.name : '…'}</span>}
                <span className="muted small">{item ? ruleset.kinds.item?.types[item.type]?.name : ''}</span>
              </span>
              {counter && <span className="inventory-uses small">{counter.name} <strong>{counter.value.current}</strong> / {counter.value.max}</span>}
              {counter && canUse && (
                <button type="button" className="small" disabled={counter.value.current <= 0} onClick={() => item && void use(item)}
                  title={`Use it: one less ${counter.name.toLowerCase()}`}>Use</button>
              )}
              {!disabled && <button type="button" className="small ghost" aria-label={`Remove ${item?.name ?? ''}`}
                onClick={() => onChange(ids.filter((_, j) => j !== i))}>✕</button>}
            </li>
          )
        })}
      </ul>
      {!disabled && <button type="button" className="small" onClick={() => setPicking(true)}>＋ Add items…</button>}
      {!disabled && ids.length > 0 && <p className="muted small">Added or removed items are kept with Save; using one counts at once.</p>}
      <ResourcePicker open={picking} title={attr.name} kinds={attr.of?.kind ? [attr.of.kind] : sagaKinds(ruleset)} multiple
        onPick={(picked) => onChange([...ids, ...picked])} onClose={() => setPicking(false)} />
    </section>
  )
}

const DEFAULT_CATEGORY: Record<string, UploadCategory> = { character: 'character', item: 'item', location: 'map', document: 'document' }

const DEFAULT_FACE = { x: 0.5, y: 0.3, size: 0.4 }
const FILL_HELP = 'Where the picture needs a background (cards, sheets, tokens, lists), this colour is drawn behind its transparent parts. It starts as the picture\'s average colour, a little darker. A standee keeps its transparency.'

/**
 * Plan 116: what every picture has besides its file: its face crop (its icon and token), the colour behind its
 * transparent parts and, for a character, the side it looks to.
 */
function PictureSettings({ img, facing, onChange }: { img: ImageValue; facing: boolean; onChange: (next: ImageValue) => void }) {
  const face = img.face || DEFAULT_FACE
  return (
    <>
      <span className="muted small">Face crop</span>
      {(['x', 'y', 'size'] as const).map((k) => (
        <label key={k} className="slider">
          {k === 'size' ? 'Zoom' : k === 'x' ? 'Left ↔ right' : 'Up ↕ down'}
          <input type="range" min={k === 'size' ? 0.1 : 0} max={1} step={0.01}
            value={k === 'size' ? 1.1 - face.size : face[k]}
            onChange={(e) => onChange({ ...img, face: { ...face, [k]: k === 'size' ? 1.1 - Number(e.target.value) : Number(e.target.value) } })} />
        </label>
      ))}
      {facing && (
        <div className="picture-setting">
          <span className="muted small" title="A standee is flipped to look to the middle of its scene">Looking</span>
          <Segmented<'left' | 'right'> value={img.facing ?? 'right'} options={[['left', '← Left'], ['right', 'Right →']]} onChange={(side) => onChange({ ...img, facing: side })} />
        </div>
      )}
      <div className="picture-setting">
        <span className="muted small">Fill colour <span className="help-dot" title={FILL_HELP} aria-label={FILL_HELP}>?</span></span>
        <input type="color" value={img.fill || '#120f16'} aria-label="Fill colour" title={FILL_HELP} onChange={(e) => onChange({ ...img, fill: e.target.value })} />
        {img.fill ? <button type="button" className="small ghost" onClick={() => onChange({ ...img, fill: null })}>No fill</button> : <span className="muted small">none</span>}
      </div>
    </>
  )
}

const TOKEN_NAMES: Record<TokenSource, string> = { portrait: 'Portrait', standee: 'Standee', icon: 'Icon' }

/** Plan 116: which picture a character's token takes: three places in order, the first picture it has is used. */
function TokenOrder({ value, used, onChange }: { value: TokenSource[]; used?: TokenSource; onChange: (next: TokenSource[]) => void }) {
  // Picking a picture for a place swaps it with the one that was there
  const put = (at: number, source: TokenSource) => {
    const next = [...value]
    const from = next.indexOf(source)
    next[from] = next[at]
    next[at] = source
    onChange(next)
  }
  return (
    <div className="token-order" title="The token takes the first of these the character has">
      {value.map((source, at) => (
        <label key={at} className={`token-order-place ${source === used ? 'used' : ''}`}>
          <span className="muted small">{['1st', '2nd', '3rd'][at]}</span>
          <select value={source} aria-label={`Token picture, ${['first', 'second', 'third'][at]} choice`} onChange={(e) => put(at, e.target.value as TokenSource)}>
            {(Object.keys(TOKEN_NAMES) as TokenSource[]).map((key) => <option key={key} value={key}>{TOKEN_NAMES[key]}</option>)}
          </select>
        </label>
      ))}
    </div>
  )
}

/**
 * Plan 116: a list of a character's pictures of one kind (portraits, standees): ＋ uploads one, a click puts one in
 * use, ⚙ opens its own settings (face crop, side, fill), ✕ removes it. One is in use while there is one. `builtIn`:
 * the app's own pictures, first in the list: they can be put in use, and nothing else.
 */
interface BuiltInPicture { key: string; name: string; url: string }
const STANDEE_SILHOUETTES: BuiltInPicture[] = [{ key: 'man', name: 'Silhouette of a man', url: SILHOUETTES.man }, { key: 'woman', name: 'Silhouette of a woman', url: SILHOUETTES.woman }]

function PictureList({ label, hint, pictures, inUse, builtIn = [], disabled, newFace, onChange }: {
  label: string
  hint: string
  pictures: ImageValue[]
  inUse: number | string | null
  builtIn?: BuiltInPicture[]
  disabled: boolean
  newFace: ImageValue['face']
  onChange: (pictures: ImageValue[], inUse: number | string | null) => void
}) {
  const { sagaId } = useSaga()
  const [uploading, setUploading] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const editing = pictures.find((p) => p.file_id === editingId) ?? null
  const remove = (id: number) => {
    const left = pictures.filter((p) => p.file_id !== id)
    onChange(left, inUse === id ? left[0]?.file_id ?? builtIn[0]?.key ?? null : inUse)
  }
  return (
    <div className="field">
      <span className="field-label">{label} <span className="muted">{pictures.length}</span></span>
      <div className="gallery">
        {builtIn.map((own) => (
          <div key={own.key} className={`gallery-item ${own.key === inUse ? 'in-use' : ''}`}>
            <button type="button" className="gallery-use" disabled={disabled} aria-pressed={own.key === inUse}
              title={own.key === inUse ? `${own.name}: in use` : `${own.name}: use this one`} aria-label={own.key === inUse ? `${own.name}: in use` : `${own.name}: use this one`}
              onClick={() => onChange(pictures, own.key)}>
              <img className="gallery-pic built-in" src={own.url} alt="" draggable={false} />
              {own.key === inUse && <span className="gallery-mark">In use</span>}
            </button>
          </div>
        ))}
        {pictures.map((img) => (
          <div key={img.file_id} className={`gallery-item ${img.file_id === inUse ? 'in-use' : ''}`}>
            <button type="button" className="gallery-use" disabled={disabled} aria-pressed={img.file_id === inUse}
              title={img.file_id === inUse ? 'In use' : 'Use this one'} aria-label={img.file_id === inUse ? `${label}: in use` : `${label}: use this one`}
              onClick={() => onChange(pictures, img.file_id)}>
              <Picture url={img.url} mode="full" fill={img.fill} className="gallery-pic" />
              {img.file_id === inUse && <span className="gallery-mark">In use</span>}
            </button>
            {!disabled && (
              <div className="gallery-actions">
                <button type="button" className="small" title="Its face crop, side and fill colour" aria-label="Picture settings" onClick={() => setEditingId(img.file_id)}>⚙</button>
                <button type="button" className="small ghost" aria-label="Remove picture" onClick={() => remove(img.file_id)}>✕</button>
              </div>
            )}
          </div>
        ))}
        {!disabled && <button type="button" className="gallery-add" aria-label={`Add to ${label}`} onClick={() => setUploading(true)}>＋</button>}
      </div>
      <span className="muted small">{hint}</span>
      <Modal open={uploading} wide title={`Add to ${label}`} onClose={() => setUploading(false)}>
        {uploading && (
          <ImageUploader sagaId={sagaId} category="character" onCancel={() => setUploading(false)} onUploaded={(file, fill) => {
            // The first one is in use at once, and so is one added while one of the app's is; a new one opens its settings
            onChange([...pictures, { file_id: file.id, url: file.url, face: newFace, facing: 'right', fill }], typeof inUse === 'number' ? inUse : file.id)
            setUploading(false)
            setEditingId(file.id)
          }} />
        )}
      </Modal>
      <Modal open={editing !== null} title="Picture settings" onClose={() => setEditingId(null)}>
        {editing && (
          <div className="image-field">
            <div className="image-previews">
              <Picture url={editing.url} mode="full" fill={editing.fill} className="preview-full" />
              <Picture url={editing.url} mode="face" face={editing.face} fill={editing.fill} className="preview-face" />
            </div>
            <div className="image-controls">
              <PictureSettings img={editing} facing onChange={(next) => onChange(pictures.map((p) => (p.file_id === next.file_id ? next : p)), inUse)} />
              <div className="button-row"><button type="button" onClick={() => setEditingId(null)}>Done</button></div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

/** Several pictures (a gallery): add, remove, and make one the main picture. */
function GalleryField({ attr, category, facing, value, disabled, onChange, onMain }: {
  attr: AttributeDef
  category: UploadCategory
  facing: boolean
  value: ImageValue[]
  disabled: boolean
  onChange: (v: unknown) => void
  onMain: (img: ImageValue) => void
}) {
  const { sagaId } = useSaga()
  const [uploading, setUploading] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const editing = value.find((p) => p.file_id === editingId) ?? null
  return (
    <div className="field">
      <span className="field-label">{attr.name} <span className="muted">{value.length}</span></span>
      <div className="gallery">
        {value.map((img) => (
          <div key={img.file_id} className="gallery-item">
            <Picture url={img.url} mode="full" fill={img.fill} className="gallery-pic" />
            {!disabled && (
              <div className="gallery-actions">
                <button type="button" className="small" title="Use as the main picture" onClick={() => onMain(img)}>★</button>
                <button type="button" className="small" title="Its face crop, side and fill colour" aria-label="Picture settings" onClick={() => setEditingId(img.file_id)}>⚙</button>
                <button type="button" className="small ghost" aria-label="Remove picture" onClick={() => onChange(value.filter((p) => p.file_id !== img.file_id))}>✕</button>
              </div>
            )}
          </div>
        ))}
        {!disabled && <button type="button" className="gallery-add" onClick={() => setUploading(true)}>＋</button>}
      </div>
      <Modal open={uploading} wide title={`Add to ${attr.name}`} onClose={() => setUploading(false)}>
        {uploading && (
          <ImageUploader sagaId={sagaId} category={category} onCancel={() => setUploading(false)} onUploaded={(file, fill) => {
            onChange([...value, { file_id: file.id, url: file.url, face: { x: 0.5, y: 0.35, size: 0.6 }, fill }])
            setUploading(false)
          }} />
        )}
      </Modal>
      <Modal open={editing !== null} title="Picture settings" onClose={() => setEditingId(null)}>
        {editing && (
          <div className="image-field">
            <div className="image-previews">
              <Picture url={editing.url} mode="full" fill={editing.fill} className="preview-full" />
              <Picture url={editing.url} mode="face" face={editing.face} fill={editing.fill} className="preview-face" />
            </div>
            <div className="image-controls">
              <PictureSettings img={editing} facing={facing} onChange={(next) => onChange(value.map((p) => (p.file_id === next.file_id ? next : p)))} />
              <div className="button-row"><button type="button" onClick={() => setEditingId(null)}>Done</button></div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

/** A link to another resource (e.g. a Location's "part of"), picked with the resource picker. */
function RefField({ attr, self, value, disabled, onChange }: { attr: AttributeDef; self?: number; value: unknown; disabled: boolean; onChange: (v: unknown) => void }) {
  const { sagaId } = useSaga()
  const [picking, setPicking] = useState(false)
  const [target, setTarget] = useState<Resource | null>(null)
  const kind = attr.of?.kind
  const id = typeof value === 'number' ? value : null
  useEffect(() => {
    if (id === null) return setTarget(null)
    if (target?.id !== id) api.resource(sagaId, id).then(setTarget).catch(() => setTarget(null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sagaId, id])
  return (
    <div className="field">
      <span className="field-label">{attr.name}</span>
      <div className="ref-field">
        {target ? <><ResourceIcon resource={target} /><strong>{target.name}</strong></> : <span className="muted">{id === null ? 'None' : '…'}</span>}
        {!disabled && <button type="button" className="small" onClick={() => setPicking(true)}>{id === null ? 'Pick…' : 'Change…'}</button>}
        {!disabled && id !== null && <button type="button" className="small ghost" onClick={() => onChange(null)}>Clear</button>}
      </div>
      <ResourcePicker open={picking} title={attr.name} kinds={kind ? [kind] : ['character', 'item', 'location']} multiple={false}
        exclude={self ? [self] : []} onPick={(ids, list) => { setTarget(list[0] ?? null); onChange(ids[0]) }} onClose={() => setPicking(false)} />
    </div>
  )
}

/** A list of resources (a character's inventory: items): add with the picker, remove, open. */
function RefListField({ attr, value, disabled, onChange }: { attr: AttributeDef; value: unknown; disabled: boolean; onChange: (v: unknown) => void }) {
  const { sagaId, ruleset } = useSaga()
  const [picking, setPicking] = useState(false)
  const [items, setItems] = useState<Resource[]>([])
  const ids = useMemo(() => (Array.isArray(value) ? (value as number[]) : []), [value])
  const kind = attr.of?.kind
  useEffect(() => {
    if (!ids.length) return setItems([])
    api.resources(sagaId, kind).then((all) => setItems(all.filter((r) => ids.includes(r.id)))).catch(() => undefined)
  }, [sagaId, kind, ids])
  const byId = new Map(items.map((r) => [r.id, r]))
  return (
    <div className="field">
      <span className="field-label">{attr.name} <span className="muted">{ids.length}</span></span>
      <div className="ref-list">
        {ids.map((id, i) => {
          const item = byId.get(id)
          return (
            <span key={`${id}-${i}`} className="sub-location">
              {item ? <><ResourceIcon resource={item} />{item.name}</> : '…'}
              {!disabled && <button type="button" className="small ghost" aria-label={`Remove ${item?.name ?? ''}`}
                onClick={() => onChange(ids.filter((_, j) => j !== i))}>✕</button>}
            </span>
          )
        })}
        {!disabled && <button type="button" className="small" onClick={() => setPicking(true)}>＋ Add…</button>}
      </div>
      <ResourcePicker open={picking} title={attr.name} kinds={kind ? [kind] : sagaKinds(ruleset)} multiple
        onPick={(picked) => onChange([...ids, ...picked])} onClose={() => setPicking(false)} />
    </div>
  )
}

/** One variable's field (its type's input), as in the character and item editors; groups' variables too. */
export function AttributeField({ attr, kind, self, value, disabled, onChange, onMain }: {
  attr: AttributeDef
  kind: string
  self?: number
  value: unknown
  disabled: boolean
  onChange: (v: unknown) => void
  onMain: (img: ImageValue) => void
}) {
  const { sagaId, saga } = useSaga()
  const [uploader, setUploader] = useState<'new' | 'edit' | null>(null)
  const category: UploadCategory = attr.category ?? DEFAULT_CATEGORY[kind] ?? 'character'

  switch (attr.type) {
    case 'text':
      return <label>{attr.name}<input value={(value as string) || ''} disabled={disabled} onChange={(e) => onChange(e.target.value)} /></label>
    case 'rich_text':
      return <label>{attr.name}<textarea rows={4} value={(value as string) || ''} disabled={disabled} onChange={(e) => onChange(e.target.value)} /></label>
    case 'number':
      return (
        <label>{attr.name}
          <input type="number" value={value === null || value === undefined ? '' : String(value)} disabled={disabled}
            onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />
        </label>
      )
    case 'boolean':
      return <label className="check"><input type="checkbox" checked={Boolean(value)} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /> {attr.name}</label>
    case 'counter': {
      // The current value stays between min and max (plan 40: past them, the server keeps the boundary)
      const c = (value as Counter) || { current: 0, max: 0 }
      const low = c.min ?? 0
      return (
        <div className="field">
          <span className="field-label">{attr.name}</span>
          <div className="grid-3">
            <label className="inline">Current<input type="number" value={c.current} min={low} max={c.max} disabled={disabled}
              onChange={(e) => onChange({ ...c, current: Number(e.target.value) })}
              onBlur={() => (c.current > c.max || c.current < low) && onChange({ ...c, current: Math.max(low, Math.min(c.max, c.current)) })} /></label>
            <label className="inline">Min<input type="number" value={low} max={c.max} disabled={disabled}
              onChange={(e) => onChange({ ...c, min: Number(e.target.value) })} /></label>
            <label className="inline">Max<input type="number" value={c.max} min={low} disabled={disabled} onChange={(e) => onChange({ ...c, max: Number(e.target.value), current: c.current === c.max ? Number(e.target.value) : c.current })} /></label>
          </div>
        </div>
      )
    }
    case 'member_ref': {
      const ids = (value as number[]) || []
      return (
        <div className="field">
          <span className="field-label">{attr.name}</span>
          <MemberPicker title={attr.name} value={ids} members={saga.members} disabled={disabled} emptyLabel="Nobody" onChange={onChange} />
        </div>
      )
    }
    case 'resource_ref':
      return attr.many ? null : <RefField attr={attr} self={self} value={value} disabled={disabled} onChange={onChange} />
    case 'image': {
      if (attr.many) return <GalleryField attr={attr} category={category} facing={kind === 'character'} value={(value as ImageValue[]) || []} disabled={disabled} onChange={onChange} onMain={onMain} />
      if (category === 'icon') {
        const icon = value as ImageValue | null
        return (
          <div className="field">
            <span className="field-label">{attr.name}</span>
            <div className="icon-field">
              <Picture url={icon?.url} mode="full" className="icon-preview round" />
              {!disabled && <button type="button" onClick={() => setUploader('new')}>{icon ? 'New icon' : 'Upload icon'}</button>}
              {!disabled && icon && <button type="button" className="ghost" onClick={() => onChange(null)}>Remove</button>}
              <span className="muted small">Shown small and round: on maps, in lists and pickers.</span>
            </div>
            <Modal open={uploader !== null} wide title="Upload an icon" onClose={() => setUploader(null)}>
              {uploader !== null && (
                <ImageUploader sagaId={sagaId} category="icon" defaultRatio="1:1" onCancel={() => setUploader(null)}
                  onUploaded={(file) => { onChange({ file_id: file.id, url: file.url, face: { x: 0.5, y: 0.5, size: 1 } }); setUploader(null) }} />
              )}
            </Modal>
          </div>
        )
      }
      const img = value as ImageValue | null
      const face = img?.face || DEFAULT_FACE
      return (
        <div className="field">
          <span className="field-label">{attr.name}</span>
          <div className="image-field">
            <div className="image-previews">
              <Picture url={img?.url} mode="full" fill={img?.fill} className="preview-full" />
              <Picture url={img?.url} mode="face" face={face} fill={img?.fill} className="preview-face" />
            </div>
            {!disabled && (
              <div className="image-controls">
                <div className="button-row">
                  <button type="button" onClick={() => setUploader('new')}>{img ? 'New picture' : 'Upload picture'}</button>
                  {img?.url && <button type="button" className="ghost" onClick={() => setUploader('edit')}>Crop / adjust</button>}
                </div>
                {img && <PictureSettings img={img} facing={kind === 'character'} onChange={onChange} />}
              </div>
            )}
          </div>
          <Modal open={uploader !== null} wide title={uploader === 'edit' ? 'Edit picture' : 'Upload a picture'} onClose={() => setUploader(null)}>
            {uploader !== null && (
              <ImageUploader
                sagaId={sagaId}
                category={category}
                initialUrl={uploader === 'edit' ? img?.url : null}
                onCancel={() => setUploader(null)}
                onUploaded={(file, fill) => {
                  // A new picture gets a centred face crop and its own fill; re-editing keeps the old ones
                  // (its side and its fill stay: a new file of the same character)
                  onChange({ file_id: file.id, url: file.url, face: uploader === 'edit' ? face : { x: 0.5, y: 0.35, size: 0.6 },
                    facing: img?.facing, fill: uploader === 'edit' ? img?.fill : fill })
                  setUploader(null)
                }}
              />
            )}
          </Modal>
        </div>
      )
    }
    case 'choice':
      return (
        <label>{attr.name}
          <select value={(value as string) ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value || null)}>
            <option value="">—</option>
            {attr.options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>
      )
    case 'calculated':
      return (
        <div className="field">
          <span className="field-label">{attr.name}</span>
          <span className="calc-value" title="Worked out by the Saga template: nobody types it">
            {value === null || value === undefined ? '—' : String(value)} <span className="muted small">calculated</span>
          </span>
        </div>
      )
    case 'date':
      return <DateInput label={attr.name} value={(value as number | null) ?? null} optional={!attr.required} emptyLabel="No date" disabled={disabled} onChange={onChange} />
    case 'list':
      if (attr.of?.type === 'resource_ref') return <RefListField attr={attr} value={value} disabled={disabled} onChange={onChange} />
      return null
    default:
      return null
  }
}
