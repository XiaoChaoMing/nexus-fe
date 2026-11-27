import { authSession } from '@/lib/api-client'
import { ApiError, NETWORK_ERROR, parseRetryAfter } from '@/lib/api-error'

/**
 * Chunked video upload (TSD video upload §4.2): `POST /v1/studio/uploads` opens a session, `PUT …/parts/{n}` sends each
 * part (sizes from the server), `POST …/complete` hands the file to transcoding. Parts go one after another over
 * XMLHttpRequest for `upload.onprogress`, through the same `/v1` origin and Bearer token as every other call.
 *
 * Not built on `apiRequest`: that one resends the whole body after a 401 and drops the body of a 202.
 */

/** Thrown (as `ApiError.code`) once `abort()` was called. */
export const UPLOAD_ABORTED = 'UPLOAD_ABORTED'

export type UploadSessionStatus = 'UPLOADING' | 'COMPLETED' | 'ABORTED' | 'EXPIRED'

export type UploadSession = {
  id: string
  status: UploadSessionStatus
  fileName: string
  sizeBytes: number
  partSize: number
  partCount: number
  /** Ascending part numbers (1-based) the server already has. */
  uploadedParts: number[]
  vodId: string | null
  createdAt: string
  expiresAt: string
}

export type UploadVisibility = 'PUBLIC' | 'HIDDEN'

export type CreateUploadRequest = {
  fileName: string
  sizeBytes: number
  contentType: string
  title: string
  description: string
  categoryId: string | null
  isMature: boolean
  visibility: UploadVisibility
}

/** `uploading` → bytes moving; `retrying` → waiting before another try of a part; `offline` → paused until the network is back. */
export type UploadPhase = 'uploading' | 'retrying' | 'offline' | 'completing'

export type UploadProgress = {
  phase: UploadPhase
  /** Never goes backwards, even when a part is resent. */
  sentBytes: number
  totalBytes: number
  /** 0–100, whole numbers. */
  percent: number
  /** Over the last few seconds; null while paused or before there is enough data. */
  bytesPerSec: number | null
  /** Set while `retrying`: try number `attempt` of `max`. */
  retry: { attempt: number; max: number } | null
}

type AuthSource = { accessToken: () => string | null; refresh: () => Promise<boolean> }

type NetworkStatus = {
  isOnline: () => boolean
  /** Resolves when the browser is back online; rejects when the signal aborts. */
  waitOnline: (signal: AbortSignal) => Promise<void>
}

export type UploadClientOptions = {
  createXhr?: () => XMLHttpRequest
  auth?: AuthSource
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>
  now?: () => number
  network?: NetworkStatus
  /** Waits before retry 1, 2, 3 of a part (and of `complete`). */
  retryDelaysMs?: readonly number[]
}

const BASE = '/v1/studio/uploads'
const PART_TIMEOUT_MS = 120_000
const DEFAULT_RETRY_DELAYS_MS = [1000, 2000, 4000] as const
const SPEED_WINDOW_MS = 5000
const PROGRESS_EVERY_MS = 200
/** `complete` answering PARTS_MISSING more often than this means something else is wrong. */
const MAX_COMPLETE_ROUNDS = 3

const enc = encodeURIComponent

// ── HTTP over XMLHttpRequest ────────────────────────────────────────────────────────────────────────────────────

type HttpRequest = {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  path: string
  json?: unknown
  blob?: Blob
  signal: AbortSignal
  onUploadProgress?: (loaded: number) => void
}

type HttpResponse = { status: number; body: unknown; retryAfter: string | null }

function abortedError(): ApiError {
  return new ApiError(0, UPLOAD_ABORTED, 'upload aborted')
}

function parseBody(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function dataOf(body: unknown): unknown {
  return isRecord(body) ? body.data : undefined
}

/** The `{error: {code, message, details}}` envelope as an ApiError (like `apiRequest`). */
function errorOf(res: HttpResponse): ApiError {
  const error = isRecord(res.body) && isRecord(res.body.error) ? res.body.error : {}
  const details = isRecord(error.details) ? error.details : {}
  const code = typeof error.code === 'string' ? error.code : res.status === 429 ? 'RATE_LIMITED' : 'INTERNAL_ERROR'
  const message = typeof error.message === 'string' ? error.message : `HTTP ${res.status}`
  const retryAfter = res.status === 429 || res.status === 503 ? parseRetryAfter(details, res.retryAfter) : null

  return new ApiError(res.status, code, message, details, retryAfter)
}

class Http {
  private readonly createXhr: () => XMLHttpRequest
  private readonly auth: AuthSource

  constructor(opts: UploadClientOptions) {
    this.createXhr = opts.createXhr ?? (() => new XMLHttpRequest())
    this.auth = opts.auth ?? authSession
  }

  /** One request; after a 401 the token is refreshed and this request alone is sent again. */
  async call(req: HttpRequest): Promise<HttpResponse> {
    const res = await this.send(req)
    if (res.status !== 401 || !(await this.auth.refresh())) return res

    return this.send(req)
  }

  private send(req: HttpRequest): Promise<HttpResponse> {
    if (req.signal.aborted) return Promise.reject(abortedError())

    return new Promise((resolve, reject) => {
      const xhr = this.createXhr()
      const onAbort = () => xhr.abort()
      const settle = () => req.signal.removeEventListener('abort', onAbort)

      xhr.open(req.method, req.path)
      xhr.setRequestHeader('Accept', 'application/json')
      const token = this.auth.accessToken()
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
      xhr.timeout = PART_TIMEOUT_MS
      if (req.onUploadProgress) {
        const report = req.onUploadProgress
        xhr.upload.onprogress = (e) => report(e.loaded)
      }
      xhr.onload = () => {
        settle()
        resolve({ status: xhr.status, body: parseBody(xhr.responseText), retryAfter: xhr.getResponseHeader('Retry-After') })
      }
      xhr.onerror = () => {
        settle()
        reject(new ApiError(0, NETWORK_ERROR, 'network error'))
      }
      xhr.ontimeout = xhr.onerror
      xhr.onabort = () => {
        settle()
        reject(req.signal.aborted ? abortedError() : new ApiError(0, NETWORK_ERROR, 'request aborted'))
      }
      req.signal.addEventListener('abort', onAbort)

      if (req.blob) {
        xhr.setRequestHeader('Content-Type', 'application/octet-stream')
        xhr.send(req.blob)
      } else if (req.json !== undefined) {
        xhr.setRequestHeader('Content-Type', 'application/json')
        xhr.send(JSON.stringify(req.json))
      } else {
        xhr.send()
      }
    })
  }
}

// ── Pure helpers ────────────────────────────────────────────────────────────────────────────────────────────────

/** Byte range [start, end) of part `n` (1-based): every part is `partSize` except the last one. */
export function partRange(session: Pick<UploadSession, 'sizeBytes' | 'partSize' | 'partCount'>, n: number): { start: number; end: number } {
  const start = (n - 1) * session.partSize
  const end = n === session.partCount ? session.sizeBytes : start + session.partSize

  return { start, end }
}

/** Part numbers 1…partCount the server does not have yet, ascending. */
export function missingParts(partCount: number, uploaded: Iterable<number>): number[] {
  const have = new Set(uploaded)

  return Array.from({ length: partCount }, (_, i) => i + 1).filter((n) => !have.has(n))
}

/** Network failures, timeouts, 5xx and the edge's 429 get another try; everything else is final. */
export function isRetryable(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false
  if (err.code === UPLOAD_ABORTED) return false

  return err.status === 0 || err.status === 408 || err.status === 429 || err.status >= 500
}

function parseSession(raw: unknown): UploadSession {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.partSize !== 'number' || typeof raw.partCount !== 'number') {
    throw new ApiError(0, 'INTERNAL_ERROR', 'bad upload session')
  }
  const parts = Array.isArray(raw.uploadedParts) ? raw.uploadedParts.filter((n): n is number => typeof n === 'number') : []
  const status = raw.status === 'COMPLETED' || raw.status === 'ABORTED' || raw.status === 'EXPIRED' ? raw.status : 'UPLOADING'

  return {
    id: raw.id,
    status,
    fileName: typeof raw.fileName === 'string' ? raw.fileName : '',
    sizeBytes: typeof raw.sizeBytes === 'number' ? raw.sizeBytes : 0,
    partSize: raw.partSize,
    partCount: raw.partCount,
    uploadedParts: [...parts].sort((a, b) => a - b),
    vodId: typeof raw.vodId === 'string' ? raw.vodId : null,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    expiresAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : '',
  }
}

function defaultSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortedError())
    const onAbort = () => {
      clearTimeout(timer)
      reject(abortedError())
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

const browserNetwork: NetworkStatus = {
  isOnline: () => typeof navigator === 'undefined' || navigator.onLine !== false,
  waitOnline: (signal) =>
    new Promise((resolve, reject) => {
      if (signal.aborted) return reject(abortedError())
      if (typeof window === 'undefined' || navigator.onLine !== false) return resolve()
      const done = () => {
        window.removeEventListener('online', onOnline)
        signal.removeEventListener('abort', onAbort)
      }
      const onOnline = () => {
        done()
        resolve()
      }
      const onAbort = () => {
        done()
        reject(abortedError())
      }
      window.addEventListener('online', onOnline)
      signal.addEventListener('abort', onAbort)
    }),
}

// ── Session calls ───────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Opens an upload session. Errors: 400 VALIDATION_FAILED, 403 NOT_CREATOR / CHANNEL_SUSPENDED, 413 FILE_TOO_LARGE
 * (`details.maxBytes`), 422 UNSUPPORTED_FORMAT, 429 UPLOAD_LIMIT_REACHED (`details.limit` ACTIVE | DAILY), 503 STORAGE_UNAVAILABLE.
 */
export async function createUploadSession(req: CreateUploadRequest, opts: UploadClientOptions = {}, signal = new AbortController().signal): Promise<UploadSession> {
  const res = await new Http(opts).call({ method: 'POST', path: BASE, json: req, signal })
  if (res.status !== 201 && res.status !== 200) throw errorOf(res)

  return parseSession(dataOf(res.body))
}

export async function getUploadSession(id: string, opts: UploadClientOptions = {}, signal = new AbortController().signal): Promise<UploadSession> {
  const res = await new Http(opts).call({ method: 'GET', path: `${BASE}/${enc(id)}`, signal })
  if (res.status !== 200) throw errorOf(res)

  return parseSession(dataOf(res.body))
}

/** `DELETE`: 204, also for a session already aborted or expired. */
export async function deleteUploadSession(id: string, opts: UploadClientOptions = {}): Promise<void> {
  const res = await new Http(opts).call({ method: 'DELETE', path: `${BASE}/${enc(id)}`, signal: new AbortController().signal })
  if (res.status >= 300 && res.status !== 404) throw errorOf(res)
}

// ── The upload itself ───────────────────────────────────────────────────────────────────────────────────────────

/**
 * Sends the parts of `file` the server is missing, then completes the session. `run()` may be called again after
 * it failed (it re-reads the session first and sends only what is missing); `abort()` stops everything and deletes
 * the session.
 */
export class ChunkedUpload {
  private readonly file: Blob
  private current: UploadSession
  private readonly onProgress: (p: UploadProgress) => void
  private readonly http: Http
  private readonly opts: UploadClientOptions
  private readonly sleep: (ms: number, signal: AbortSignal) => Promise<void>
  private readonly now: () => number
  private readonly network: NetworkStatus
  private readonly delays: readonly number[]
  private readonly controller = new AbortController()
  private readonly done = new Set<number>()
  private runs = 0
  private running = false
  private phase: UploadPhase = 'uploading'
  private retry: UploadProgress['retry'] = null
  private partLoaded = 0
  private shownBytes = 0
  private transferred = 0
  private samples: { at: number; bytes: number }[] = []
  private lastEmit = 0

  constructor(file: Blob, session: UploadSession, onProgress: (p: UploadProgress) => void = () => {}, opts: UploadClientOptions = {}) {
    this.file = file
    this.current = session
    this.onProgress = onProgress
    this.opts = opts
    this.http = new Http(opts)
    this.sleep = opts.sleep ?? defaultSleep
    this.now = opts.now ?? Date.now
    this.network = opts.network ?? browserNetwork
    this.delays = opts.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS
    for (const n of session.uploadedParts) this.done.add(n)
    this.shownBytes = this.doneBytes()
  }

  get session(): UploadSession {
    return this.current
  }

  get aborted(): boolean {
    return this.controller.signal.aborted
  }

  /** Uploads what is missing and completes; resolves with the new VOD id. */
  async run(): Promise<{ vodId: string }> {
    if (this.aborted) throw abortedError()
    if (this.running) throw new ApiError(0, 'INVALID_STATE', 'upload already running')
    this.running = true
    try {
      if (this.runs++ > 0) await this.sync()

      for (let round = 0; ; round++) {
        for (const n of missingParts(this.current.partCount, this.done)) {
          const sent = await this.sendPart(n)
          // 409 INVALID_STATE: the session is already COMPLETED — `complete` answers with its vodId.
          if (!sent) break
        }
        const result = await this.complete()
        if ('vodId' in result) return result
        if (round + 1 >= MAX_COMPLETE_ROUNDS) throw new ApiError(409, 'PARTS_MISSING', 'parts still missing', { missing: result.missing })
        for (const n of result.missing) this.done.delete(n)
      }
    } finally {
      this.running = false
    }
  }

  /** Stops the transfer and deletes the session (best effort). */
  async abort(): Promise<void> {
    if (this.aborted) return
    this.controller.abort()
    await deleteUploadSession(this.current.id, this.opts).catch(() => undefined)
  }

  private get signal(): AbortSignal {
    return this.controller.signal
  }

  /** Re-reads the session: what the server has is the truth. */
  private async sync() {
    const session = await this.withRetry(() => getUploadSession(this.current.id, this.opts, this.signal))
    if (session.status === 'EXPIRED' || session.status === 'ABORTED') throw new ApiError(410, 'UPLOAD_EXPIRED', 'upload expired')
    this.current = session
    this.done.clear()
    for (const n of session.uploadedParts) this.done.add(n)
    if (session.status === 'COMPLETED') for (let n = 1; n <= session.partCount; n++) this.done.add(n)
  }

  /** false when the server says the session is already completed. */
  private async sendPart(n: number): Promise<boolean> {
    const { start, end } = partRange(this.current, n)
    const blob = this.file.slice(start, end)
    try {
      await this.withRetry(async () => {
        this.partLoaded = 0
        const res = await this.http.call({
          method: 'PUT',
          path: `${BASE}/${enc(this.current.id)}/parts/${n}`,
          blob,
          signal: this.signal,
          onUploadProgress: (loaded) => this.onPartProgress(loaded),
        })
        if (res.status !== 200 && res.status !== 204) throw errorOf(res)
      })
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code === 'INVALID_STATE') return false
      throw err
    }
    this.partLoaded = 0
    this.done.add(n)
    this.emit(true)

    return true
  }

  private async complete(): Promise<{ vodId: string } | { missing: number[] }> {
    this.setPhase('completing')
    try {
      return await this.withRetry(async () => {
        const res = await this.http.call({ method: 'POST', path: `${BASE}/${enc(this.current.id)}/complete`, signal: this.signal })
        if (res.status === 409) {
          const err = errorOf(res)
          if (err.code !== 'PARTS_MISSING') throw err
          const missing = Array.isArray(err.details.missing) ? err.details.missing.filter((m): m is number => typeof m === 'number') : []
          if (missing.length === 0) throw err

          return { missing }
        }
        if (res.status !== 202 && res.status !== 200) throw errorOf(res)
        const data = dataOf(res.body)
        const vodId = isRecord(data) && typeof data.vodId === 'string' ? data.vodId : null
        if (!vodId) throw new ApiError(res.status, 'INTERNAL_ERROR', 'complete without vodId')
        if (isRecord(data) && isRecord(data.upload)) this.current = parseSession(data.upload)

        return { vodId }
      })
    } finally {
      if (this.phase === 'completing') this.setPhase('uploading')
    }
  }

  /**
   * Runs `attempt` with up to `delays.length` retries. Being offline does not count: the upload waits for the
   * network and tries again.
   */
  private async withRetry<T>(attempt: () => Promise<T>): Promise<T> {
    const restore = this.phase === 'completing' ? 'completing' : 'uploading'
    let retries = 0
    for (;;) {
      if (!this.network.isOnline()) await this.waitOnline()
      try {
        const out = await attempt()
        if (this.phase !== restore) this.setPhase(restore)

        return out
      } catch (err) {
        if (this.aborted) throw abortedError()
        if (!isRetryable(err)) throw err
        if (!this.network.isOnline()) continue
        if (retries >= this.delays.length) throw err
        retries++
        this.setPhase('retrying', { attempt: retries, max: this.delays.length })
        const wait = err instanceof ApiError && err.retryAfterSec !== null ? err.retryAfterSec * 1000 : (this.delays[retries - 1] ?? 0)
        await this.sleep(wait, this.signal)
      }
    }
  }

  private async waitOnline() {
    const back = this.phase === 'completing' ? 'completing' : 'uploading'
    this.setPhase('offline')
    await this.network.waitOnline(this.signal)
    this.setPhase(back)
  }

  private onPartProgress(loaded: number) {
    const delta = loaded - this.partLoaded
    if (delta > 0) this.transferred += delta
    this.partLoaded = Math.max(this.partLoaded, loaded)
    this.emit(false)
  }

  private doneBytes(): number {
    let sum = 0
    for (const n of this.done) {
      const { start, end } = partRange(this.current, n)
      sum += end - start
    }

    return sum
  }

  private setPhase(phase: UploadPhase, retry: UploadProgress['retry'] = null) {
    this.phase = phase
    this.retry = retry
    if (phase !== 'uploading') this.samples = []
    this.emit(true)
  }

  private speed(at: number): number | null {
    if (this.phase !== 'uploading') return null
    this.samples.push({ at, bytes: this.transferred })
    while (this.samples.length > 2 && at - (this.samples[1]?.at ?? at) >= SPEED_WINDOW_MS) this.samples.shift()
    const first = this.samples[0]
    if (!first || at - first.at < 1000) return null

    return ((this.transferred - first.bytes) * 1000) / (at - first.at)
  }

  private emit(force: boolean) {
    const at = this.now()
    const total = this.current.sizeBytes
    this.shownBytes = Math.min(total, Math.max(this.shownBytes, this.doneBytes() + this.partLoaded))
    const bytesPerSec = this.speed(at)
    if (!force && at - this.lastEmit < PROGRESS_EVERY_MS) return
    this.lastEmit = at
    this.onProgress({
      phase: this.phase,
      sentBytes: this.shownBytes,
      totalBytes: total,
      percent: total > 0 ? Math.floor((this.shownBytes / total) * 100) : 0,
      bytesPerSec,
      retry: this.retry,
    })
  }
}
