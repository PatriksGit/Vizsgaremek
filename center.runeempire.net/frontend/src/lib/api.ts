import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'

/*
 * Axios client for the Laravel API. Session login: axios already echoes the
 * XSRF-TOKEN cookie back as the X-XSRF-TOKEN header on same-origin requests
 * (its default names match Laravel's), so this module only makes sure the
 * cookie exists and turns every failure into an ApiError.
 */

export const GENERIC_ERROR = 'Váratlan hiba történt, próbáld újra később.'

/**
 * The statuses a proxy or a maintenance answers with: the server is not there, rather than broken.
 * Shared by the toasts (toApiError) and the error page. Production sits behind a Cloudflare Tunnel,
 * where a stopped backend answers 502 and a stopped tunnel 530; Cloudflare's 520-523 come only from
 * a proxied origin without a tunnel.
 */
export const SERVER_DOWN_STATUSES = [502, 503, 504, 530]

/** A failed API call, with the backend's per-field messages when it sent any (422). */
export class ApiError extends Error {
  readonly status: number
  readonly fieldErrors: Record<string, string>
  /** The backend's stable reason (e.g. 'auth.code_recently_sent'); null when no backend answered. */
  readonly code: string | null
  /** Extra data of that code, e.g. resend_at. */
  readonly details: Record<string, unknown>
  /** Seconds from the Retry-After header: a duration, so the visitor's clock does not matter. */
  readonly retryAfter: number | null
  /** No answer within the timeout: the connection worked, the server did not answer (status 0 too). */
  readonly timedOut: boolean

  constructor(
    status: number,
    message: string,
    fieldErrors: Record<string, string> = {},
    {
      code = null,
      details = {},
      retryAfter = null,
      timedOut = false,
    }: { code?: string | null; details?: Record<string, unknown>; retryAfter?: number | null; timedOut?: boolean } = {},
  ) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
    this.code = code
    this.details = details
    this.retryAfter = retryAfter
    this.timedOut = timedOut
  }
}

/** The backend's own reason for a failure (e.g. 'auth.reset_expired'). */
export const hasCode = (error: unknown, code: string): error is ApiError => error instanceof ApiError && error.code === code

export const hasStatus = (error: unknown, status: number): error is ApiError => error instanceof ApiError && error.status === status

/** A query's `retry`: up to `times` more tries, but never after a 4xx -- why: that answer will not change on its own. */
export const retryUnlessRefused = (times: number) => (failures: number, error: Error) =>
  failures < times && !(error instanceof ApiError && error.status >= 400 && error.status < 500)

/**
 * A write the browser never sent: the device was offline when it was pressed, so it surely did not happen and may be sent
 * again. Not a lost answer: offline later, while the request is on its way, stays a status 0 ApiError (it may have landed).
 */
export class NotSentError extends ApiError {
  constructor() {
    super(0, 'Nincs internetkapcsolat, így semmi nem ment el. Próbáld újra, ha visszajött.')
  }
}

/**
 * What to tell the player about a failed call: an ApiError's message (already Hungarian, see toApiError),
 * anything else (a crash in our own code) the fallback. The one "error to text" step of the whole app.
 */
export function formMessage(error: unknown, fallback = GENERIC_ERROR): string {
  return error instanceof ApiError ? error.message : fallback
}

/**
 * The server's clock at a response (epoch ms), from its Date header; the visitor's clock without one. The one place the
 * app reads the server's time: the visitor's clock can be hours or a day off.
 */
export function serverMoment(dateHeader: unknown): number {
  const moment = Date.parse(String(dateHeader))
  return Number.isNaN(moment) ? Date.now() : moment
}

export const http = axios.create({
  baseURL: '/api',
  headers: { Accept: 'application/json' },
  // A hanging backend ends in an error the page can show, not in an endless wait.
  timeout: 15_000,
  // A timeout gets its own code (ETIMEDOUT), apart from an aborted request (ECONNABORTED).
  transitional: { clarifyTimeoutError: true },
})

/** The envelope the API answers a resource in: the payload sits under `data`. */
export type Envelope<T> = { data: T }

function hasXsrfCookie(): boolean {
  return document.cookie.split('; ').some((entry) => entry.startsWith('XSRF-TOKEN='))
}

function fetchCsrfCookie() {
  return http.get('/sanctum/csrf-cookie')
}

// State-changing requests need the XSRF cookie; the first one of a visit fetches it.
http.interceptors.request.use(async (config) => {
  if (config.method === 'get') return config
  // Offline nothing can leave: said as such, a lost transfer or purchase would claim that the runes may have gone.
  if (!navigator.onLine) throw new NotSentError()
  if (!hasXsrfCookie()) await fetchCsrfCookie()
  return config
})

type RetriableConfig = InternalAxiosRequestConfig & { csrfRetried?: boolean }

http.interceptors.response.use(undefined, async (error: unknown) => {
  if (!axios.isAxiosError(error)) throw error

  // An expired session takes its CSRF token with it: fetch a fresh one and try once more.
  const config = error.config as RetriableConfig | undefined
  if (error.response?.status === 419 && config && !config.csrfRetried) {
    config.csrfRetried = true
    await fetchCsrfCookie()
    return http(config)
  }

  throw toApiError(error)
})

type ErrorBody = { message?: unknown; code?: unknown; errors?: Record<string, unknown>; details?: unknown }

function toApiError(error: AxiosError): ApiError {
  const response = error.response
  // The request may well have arrived (a registration mails its code before it answers): the answer did not.
  if (!response && error.code === AxiosError.ETIMEDOUT) {
    return new ApiError(0, 'A szerver nem válaszolt időben, próbáld újra később.', {}, { timedOut: true })
  }
  if (!response) return new ApiError(0, 'Nem sikerült elérni a szervert. Ellenőrizd az internetkapcsolatod.')

  // The dev proxy answers with an empty or HTML body while the backend is down.
  const body: ErrorBody = typeof response.data === 'object' && response.data !== null ? response.data : {}
  const backendMessage = typeof body.message === 'string' ? body.message : undefined

  const fieldErrors: Record<string, string> = {}
  for (const [field, messages] of Object.entries(body.errors ?? {})) {
    if (Array.isArray(messages) && typeof messages[0] === 'string') {
      fieldErrors[field] = messages[0]
    }
  }

  const code = typeof body.code === 'string' ? body.code : null
  const retryAfterHeader = Number(response.headers?.['retry-after'])
  const extra = {
    code,
    details: typeof body.details === 'object' && body.details !== null ? (body.details as Record<string, unknown>) : {},
    retryAfter: Number.isInteger(retryAfterHeader) && retryAfterHeader >= 0 ? retryAfterHeader : null,
  }

  // Cloudflare's challenge (Under Attack mode, a clearance that ran out) stopped it before the backend: only a page load
  // can pass that check, so trying again from this page fails the same way.
  if (response.headers?.['cf-mitigated'] === 'challenge') {
    return new ApiError(response.status, 'A biztonsági ellenőrzés lejárt. Frissítsd az oldalt, aztán próbáld újra.', {}, extra)
  }

  if (response.status === 419) {
    return new ApiError(419, 'A munkamenet lejárt. Frissítsd az oldalt, és ellenőrizd, hogy a sütik engedélyezve vannak.', {}, extra)
  }

  // Every coded backend message is written for players, whatever the status;
  // server_error's may hold raw exception text while the backend runs in debug mode.
  if (code && code !== 'server_error') {
    return new ApiError(response.status, backendMessage ?? GENERIC_ERROR, fieldErrors, extra)
  }

  // A proxy (Vite in dev, Cloudflare in production) answering for a backend that is down.
  if (!backendMessage && SERVER_DOWN_STATUSES.includes(response.status)) {
    return new ApiError(response.status, 'A szerver most nem érhető el, próbáld újra később.', {}, extra)
  }

  // A limit in front of the backend (Cloudflare's rate limiting rule) answers without our text: what it is, and the wait.
  if (!backendMessage && response.status === 429) return new ApiError(429, tooManyRequestsText(extra.retryAfter), {}, extra)

  // Without a code only these statuses carry a message meant for players.
  const message = backendMessage && !code && [403, 422, 429, 503].includes(response.status) ? backendMessage : GENERIC_ERROR

  return new ApiError(response.status, message, fieldErrors, extra)
}

/** The wait as the backend's own 429 says it (RateLimitServiceProvider): seconds, minutes or hours, rounded up. */
function tooManyRequestsText(seconds: number | null): string {
  if (seconds === null) return 'Túl sok kérés érkezett. Várj egy kicsit, aztán próbáld újra.'
  const wait = seconds < 60 ? `${seconds} másodperc` : seconds <= 3600 ? `${Math.ceil(seconds / 60)} perc` : `${Math.ceil(seconds / 3600)} óra`
  return `Túl sok kérés érkezett. Próbáld újra ${wait} múlva.`
}
