const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const TOKEN_KEY = 'sagacraft_token'

export function apiUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path
  return `${API_URL.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`
}

export function wsUrl(path: string): string {
  return apiUrl(path).replace(/^http/, 'ws')
}

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token: string) => localStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => localStorage.removeItem(TOKEN_KEY)

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function errorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: string; loc?: unknown[] }
      const field = Array.isArray(first.loc) ? first.loc[first.loc.length - 1] : ''
      return field ? `${String(field)}: ${first.msg}` : first.msg || fallback
    }
  }
  return fallback
}

/** What came back, read once: its status and its text (each caller parses its own copy). */
interface Answer { ok: boolean; status: number; text: string }
const answerOf = async (response: Response): Promise<Answer> => ({ ok: response.ok, status: response.status, text: await response.text().catch(() => '') })

function handle<T>(response: Answer, hadToken: boolean, path: string): T {
  let body: unknown = null
  try { body = response.text ? JSON.parse(response.text) : null } catch { body = null }
  if (!response.ok) {
    // (The live link's screen needs no sign-in: an old token there must not send it to the login page)
    if (response.status === 401 && hadToken && !path.startsWith('/api/auth/login') && !window.location.pathname.startsWith('/live/')) {
      clearToken()
      window.location.href = '/login'
    }
    throw new ApiError(response.status, errorMessage(body, `Request failed (${response.status})`))
  }
  return body as T
}

/** Plan 75: the Stage the user is on (its Play or Build), sent with every request so that what they change from it is a
 *  step of its undo stack. The last one shown wins (a Stage page sets it while it's open). */
let stageContexts: { stage: number; stack: 'play' | 'build' }[] = []
export function setStageContext(context: { stage: number; stack: 'play' | 'build' }): () => void {
  stageContexts = [...stageContexts, context]
  return () => { stageContexts = stageContexts.filter((c) => c !== context) }
}

/**
 * Plan 115: what this screen shows of each Set beyond what players see (the take being prepared, the desktop being
 * prepared), sent with every request (`X-SagaCraft-Shown`): the server's answers hold that part and no other.
 */
const shown = new Map<number, Record<string, number>>()
export function setShown(setId: number, key: string, value: number | null): void {
  const own = { ...shown.get(setId) }
  if (value === null) delete own[key]
  else own[key] = value
  if (Object.keys(own).length) shown.set(setId, own)
  else shown.delete(setId)
  // (the most recent Sets win: a header has a size)
  while (shown.size > 40) shown.delete(shown.keys().next().value as number)
}
export const shownHeader = (): string | null => (shown.size ? JSON.stringify(Object.fromEntries(shown)) : null)

/**
 * Reads asked for at the same moment (two parts of a page opening together, each wanting the same list) go out once:
 * the same GET asked again before the browser's next task shares the first one's answer. Only then: a read asked
 * later (after a save, on a push from the server) is always a new request, so it never gets an answer older than
 * what it's asking about.
 */
const sameMoment = new Map<string, Promise<Answer>>()

/**
 * Every change carries an id (`X-SagaCraft-Request`), which the server's push about it names. Changes whose answer
 * was the changed Stage are kept here (the latest), so a page that got the answer needn't read the Stage again when
 * the push arrives.
 */
const stageAnswers = new Map<string, number>()
let requests = 0
const tab = Math.random().toString(36).slice(2, 10)
/** The Stage a change of this page's was answered with, by the change's id (undefined: none, or not this page's). */
export const stageAnswered = (requestId: string | null | undefined): number | undefined => (requestId ? stageAnswers.get(requestId) : undefined)

/** JSON request with the stored token. A 401 sends the user back to the login page. */
export async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  const stage = stageContexts[stageContexts.length - 1]
  if (stage && options.method && options.method !== 'GET') headers['X-SagaCraft-Stage'] = `${stage.stage}:${stage.stack}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const parts = shownHeader()
  if (parts) headers['X-SagaCraft-Shown'] = parts
  const send = () => fetch(apiUrl(path), {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  }).then(answerOf)
  if ((options.method || 'GET') !== 'GET' || options.body !== undefined) {
    const id = `${tab}-${++requests}`
    headers['X-SagaCraft-Request'] = id
    const result = handle<T>(await send(), Boolean(token), path)
    const stage = result as { id?: unknown; sets?: unknown } | null
    if (stage && typeof stage === 'object' && typeof stage.id === 'number' && Array.isArray(stage.sets)) {
      stageAnswers.set(id, stage.id)
      if (stageAnswers.size > 50) stageAnswers.delete(stageAnswers.keys().next().value as string)
    }
    return result
  }
  const key = `${token ?? ''} ${path} ${parts ?? ''}`
  let answer = sameMoment.get(key)
  if (!answer) {
    answer = send()
    sameMoment.set(key, answer)
    setTimeout(() => { if (sameMoment.get(key) === answer) sameMoment.delete(key) }, 0)
  }
  return handle<T>(await answer, Boolean(token), path)
}

export async function upload<T>(path: string, file: Blob, filename = 'upload', fields: Record<string, string> = {}): Promise<T> {
  const token = getToken()
  const form = new FormData()
  form.append('file', file, filename)
  Object.entries(fields).forEach(([key, value]) => form.append(key, value))
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  })
  return handle<T>(await answerOf(response), Boolean(token), path)
}
