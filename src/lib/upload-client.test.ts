import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api-error'
import { ChunkedUpload, createUploadSession, isRetryable, missingParts, partRange, UPLOAD_ABORTED, type UploadClientOptions, type UploadProgress, type UploadSession } from './upload-client'

type Req = { method: string; url: string; headers: Record<string, string>; size: number | null; json: unknown }
type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | 'network-error' | 'hang'
type Handler = (req: Req) => Reply

/** Just enough of XMLHttpRequest for the client: answers come from `handler`, a Blob body reports progress twice. */
class FakeXhr {
  method = ''
  url = ''
  headers: Record<string, string> = {}
  status = 0
  responseText = ''
  timeout = 0
  upload: { onprogress: ((e: { loaded: number; total: number; lengthComputable: boolean }) => void) | null } = { onprogress: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  ontimeout: (() => void) | null = null
  private replyHeaders: Record<string, string> = {}
  private pending = false
  private readonly server: Server

  constructor(server: Server) {
    this.server = server
  }

  open(method: string, url: string) {
    this.method = method
    this.url = url
  }

  setRequestHeader(k: string, v: string) {
    this.headers[k] = v
  }

  getResponseHeader(k: string): string | null {
    return this.replyHeaders[k] ?? null
  }

  send(body?: Blob | string | null) {
    const size = body instanceof Blob ? body.size : null
    const req: Req = { method: this.method, url: this.url, headers: { ...this.headers }, size, json: typeof body === 'string' ? JSON.parse(body) : null }
    this.server.log.push(req)
    this.pending = true
    setTimeout(() => {
      if (!this.pending) return
      const reply = this.server.handler(req)
      if (reply === 'hang') {
        this.server.onHang?.()

        return
      }
      if (size !== null) {
        this.upload.onprogress?.({ loaded: Math.floor(size / 2), total: size, lengthComputable: true })
        this.upload.onprogress?.({ loaded: size, total: size, lengthComputable: true })
      }
      this.pending = false
      if (reply === 'network-error') return this.onerror?.()
      this.status = reply.status
      this.responseText = reply.body === undefined ? '' : JSON.stringify(reply.body)
      this.replyHeaders = reply.headers ?? {}
      this.onload?.()
    }, 0)
  }

  abort() {
    if (!this.pending) return
    this.pending = false
    this.onabort?.()
  }
}

class Server {
  log: Req[] = []
  handler: Handler
  onHang?: () => void
  token = 'token-1'
  refreshes = 0

  constructor(handler: Handler) {
    this.handler = handler
  }

  options(extra: Partial<UploadClientOptions> = {}): UploadClientOptions & { delays: number[] } {
    const delays: number[] = []

    return {
      // The fake only covers what the client uses.
      createXhr: () => new FakeXhr(this) as unknown as XMLHttpRequest,
      auth: {
        accessToken: () => this.token,
        refresh: async () => {
          this.refreshes++
          this.token = `token-${this.refreshes + 1}`

          return true
        },
      },
      sleep: async (ms) => {
        delays.push(ms)
      },
      network: { isOnline: () => true, waitOnline: async () => {} },
      delays,
      ...extra,
    }
  }

  puts(n?: number): Req[] {
    return this.log.filter((r) => r.method === 'PUT' && (n === undefined || r.url.endsWith(`/parts/${n}`)))
  }
}

const MiB = 1024 * 1024
/** 20 MiB in 8 MiB parts: 8 + 8 + 4. */
const session = (over: Partial<UploadSession> = {}): UploadSession => ({
  id: 'up-1',
  status: 'UPLOADING',
  fileName: 'hoc-go-1.mp4',
  sizeBytes: 20 * MiB,
  partSize: 8 * MiB,
  partCount: 3,
  uploadedParts: [],
  vodId: null,
  createdAt: '2026-11-04T00:00:00Z',
  expiresAt: '2026-11-05T00:00:00Z',
  ...over,
})
const file = () => new Blob([new Uint8Array(20 * MiB)])
const ok = (n: number): Reply => ({ status: 200, body: { data: { partNumber: n, receivedBytes: 0 } } })
const completed: Reply = { status: 202, body: { data: { vodId: 'vod-9', upload: { ...session(), status: 'COMPLETED', uploadedParts: [1, 2, 3], vodId: 'vod-9' } } } }
const partOf = (url: string) => Number(url.split('/parts/')[1])

/** Every part succeeds, `complete` answers 202. */
const happy: Handler = (r) => (r.method === 'PUT' ? ok(partOf(r.url)) : r.url.endsWith('/complete') ? completed : { status: 404 })

describe('upload-client helpers', () => {
  it('cuts parts at partSize and gives the last part the rest', () => {
    const s = session()
    expect(partRange(s, 1)).toEqual({ start: 0, end: 8 * MiB })
    expect(partRange(s, 3)).toEqual({ start: 16 * MiB, end: 20 * MiB })
    expect(missingParts(5, [4, 1])).toEqual([2, 3, 5])
  })

  it('retries network failures, 5xx and 429 but not client errors', () => {
    expect(isRetryable(new ApiError(0, 'NETWORK_ERROR', ''))).toBe(true)
    expect(isRetryable(new ApiError(503, 'STORAGE_UNAVAILABLE', ''))).toBe(true)
    expect(isRetryable(new ApiError(429, 'RATE_LIMITED', ''))).toBe(true)
    expect(isRetryable(new ApiError(410, 'UPLOAD_EXPIRED', ''))).toBe(false)
    expect(isRetryable(new ApiError(400, 'INVALID_PART', ''))).toBe(false)
    expect(isRetryable(new ApiError(0, UPLOAD_ABORTED, ''))).toBe(false)
  })
})

describe('ChunkedUpload', () => {
  it('sends the parts one by one with the right sizes, then completes', async () => {
    const server = new Server(happy)
    const progress: UploadProgress[] = []
    const result = await new ChunkedUpload(file(), session(), (p) => progress.push(p), server.options()).run()

    expect(result).toEqual({ vodId: 'vod-9' })
    expect(server.log.map((r) => `${r.method} ${r.url}`)).toEqual([
      'PUT /v1/studio/uploads/up-1/parts/1',
      'PUT /v1/studio/uploads/up-1/parts/2',
      'PUT /v1/studio/uploads/up-1/parts/3',
      'POST /v1/studio/uploads/up-1/complete',
    ])
    expect(server.puts().map((r) => r.size)).toEqual([8 * MiB, 8 * MiB, 4 * MiB])
    expect(server.puts()[0]?.headers).toMatchObject({ Authorization: 'Bearer token-1', 'Content-Type': 'application/octet-stream' })
    // Never backwards, ends at 100 %.
    const sent = progress.map((p) => p.sentBytes)
    expect(sent).toEqual([...sent].sort((a, b) => a - b))
    expect(progress.at(-1)?.percent).toBe(100)
    expect(progress.some((p) => p.phase === 'completing')).toBe(true)
  })

  it('retries a failing part with backoff and sends only that part again', async () => {
    let failures = 2
    const server = new Server((r) => (r.method === 'PUT' && partOf(r.url) === 2 && failures-- > 0 ? 'network-error' : happy(r)))
    const opts = server.options()
    const progress: UploadProgress[] = []
    await new ChunkedUpload(file(), session(), (p) => progress.push(p), opts).run()

    expect(server.puts(1)).toHaveLength(1)
    expect(server.puts(2)).toHaveLength(3)
    expect(server.puts(3)).toHaveLength(1)
    expect(opts.delays).toEqual([1000, 2000])
    expect(progress.filter((p) => p.phase === 'retrying').map((p) => p.retry)).toEqual([
      { attempt: 1, max: 3 },
      { attempt: 2, max: 3 },
    ])
  })

  it('gives up after three retries, then resumes with only the parts the server is missing', async () => {
    let down = true
    const server = new Server((r) => {
      if (r.method === 'GET') return { status: 200, body: { data: session({ uploadedParts: [1] }) } }
      if (down && r.method === 'PUT' && partOf(r.url) === 2) return 'network-error'

      return happy(r)
    })
    const upload = new ChunkedUpload(file(), session(), () => {}, server.options())

    await expect(upload.run()).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
    expect(server.puts(2)).toHaveLength(4)

    down = false
    server.log = []
    await expect(upload.run()).resolves.toEqual({ vodId: 'vod-9' })
    expect(server.log.map((r) => `${r.method} ${r.url}`)).toEqual([
      'GET /v1/studio/uploads/up-1',
      'PUT /v1/studio/uploads/up-1/parts/2',
      'PUT /v1/studio/uploads/up-1/parts/3',
      'POST /v1/studio/uploads/up-1/complete',
    ])
  })

  it('refreshes the token after a 401 and resends only that part', async () => {
    const server = new Server((r) => (r.method === 'PUT' && partOf(r.url) === 2 && r.headers.Authorization === 'Bearer token-1' ? { status: 401, body: { error: { code: 'UNAUTHORIZED' } } } : happy(r)))
    await new ChunkedUpload(file(), session(), () => {}, server.options()).run()

    expect(server.refreshes).toBe(1)
    expect(server.puts(1)).toHaveLength(1)
    expect(server.puts(2).map((r) => r.headers.Authorization)).toEqual(['Bearer token-1', 'Bearer token-2'])
    expect(server.puts(3)[0]?.headers.Authorization).toBe('Bearer token-2')
  })

  it('aborts the part in flight and deletes the session', async () => {
    const server = new Server((r) => (r.method === 'PUT' && partOf(r.url) === 2 ? 'hang' : r.method === 'DELETE' ? { status: 204 } : happy(r)))
    const upload = new ChunkedUpload(file(), session(), () => {}, server.options())
    server.onHang = () => void upload.abort()

    await expect(upload.run()).rejects.toMatchObject({ code: UPLOAD_ABORTED })
    expect(upload.aborted).toBe(true)
    expect(server.log.at(-1)).toMatchObject({ method: 'DELETE', url: '/v1/studio/uploads/up-1' })
    await expect(upload.run()).rejects.toMatchObject({ code: UPLOAD_ABORTED })
  })

  it('sends the parts `complete` reports missing, then completes again', async () => {
    let first = true
    const server = new Server((r) => {
      if (r.url.endsWith('/complete') && first) {
        first = false

        return { status: 409, body: { error: { code: 'PARTS_MISSING', details: { missing: [2] } } } }
      }

      return happy(r)
    })
    await expect(new ChunkedUpload(file(), session(), () => {}, server.options()).run()).resolves.toEqual({ vodId: 'vod-9' })
    expect(server.puts(2)).toHaveLength(2)
    expect(server.log.filter((r) => r.url.endsWith('/complete'))).toHaveLength(2)
  })

  it('skips parts the server already has', async () => {
    const server = new Server(happy)
    await new ChunkedUpload(file(), session({ uploadedParts: [1, 3] }), () => {}, server.options()).run()
    expect(server.puts().map((r) => partOf(r.url))).toEqual([2])
  })

  it('stops at once on an expired session (410), without retrying', async () => {
    const server = new Server((r) => (r.method === 'PUT' ? { status: 410, body: { error: { code: 'UPLOAD_EXPIRED' } } } : happy(r)))
    const opts = server.options()
    await expect(new ChunkedUpload(file(), session(), () => {}, opts).run()).rejects.toMatchObject({ status: 410, code: 'UPLOAD_EXPIRED' })
    expect(server.puts()).toHaveLength(1)
    expect(opts.delays).toEqual([])
  })

  it('pauses while offline and carries on when the network is back', async () => {
    let online = false
    const server = new Server(happy)
    const progress: UploadProgress[] = []
    const opts = server.options({
      network: {
        isOnline: () => online,
        waitOnline: async () => {
          online = true
        },
      },
    })
    await new ChunkedUpload(file(), session(), (p) => progress.push(p), opts).run()

    expect(progress[0]?.phase).toBe('offline')
    expect(server.puts()).toHaveLength(3)
    expect(opts.delays).toEqual([])
  })

  it('reports the upload speed over the last seconds', async () => {
    let clock = 0
    const server = new Server((r) => {
      clock += 1000

      return happy(r)
    })
    const progress: UploadProgress[] = []
    await new ChunkedUpload(file(), session(), (p) => progress.push(p), server.options({ now: () => clock })).run()
    const speeds = progress.map((p) => p.bytesPerSec).filter((s): s is number => s !== null)
    expect(speeds.length).toBeGreaterThan(0)
    expect(speeds.every((s) => s > 0)).toBe(true)
  })
})

describe('createUploadSession', () => {
  const body = { fileName: 'a.mp4', sizeBytes: 10, contentType: 'video/mp4', title: 'a', description: '', categoryId: null, isMature: false, visibility: 'PUBLIC' as const }

  it('returns the session the server opened', async () => {
    const server = new Server(() => ({ status: 201, body: { data: session({ partCount: 1 }) } }))
    await expect(createUploadSession(body, server.options())).resolves.toMatchObject({ id: 'up-1', partCount: 1, uploadedParts: [] })
    expect(server.log[0]).toMatchObject({ method: 'POST', url: '/v1/studio/uploads', json: body })
  })

  it('maps the limit error with its retry delay', async () => {
    const server = new Server(() => ({ status: 429, body: { error: { code: 'UPLOAD_LIMIT_REACHED', details: { limit: 'ACTIVE', retryAfterSec: 120 } } } }))
    const err = await createUploadSession(body, server.options()).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 429, code: 'UPLOAD_LIMIT_REACHED', retryAfterSec: 120, details: { limit: 'ACTIVE' } })
  })
})
