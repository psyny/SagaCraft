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
 * Reads asked for at the same moment (two parts of a page opening together, each wanting the same list) go out once:
 * the same GET asked again before the browser's next task shares the first one's answer. Only then: a read asked
 * later (after a save, on a push from the server) is always a new request, so it never gets an answer older than
 * what it's asking about.
 */
const sameMoment = new Map<string, Promise<Answer>>()

/** JSON request with the stored token. A 401 sends the user back to the login page. */
export async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  const stage = stageContexts[stageContexts.length - 1]
  if (stage && options.method && options.method !== 'GET') headers['X-SagaCraft-Stage'] = `${stage.stage}:${stage.stack}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const send = () => fetch(apiUrl(path), {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  }).then(answerOf)
  if ((options.method || 'GET') !== 'GET' || options.body !== undefined) return handle<T>(await send(), Boolean(token), path)
  const key = `${token ?? ''} ${path}`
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
