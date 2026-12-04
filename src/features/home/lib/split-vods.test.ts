import { describe, expect, it } from 'vitest'
import type { Vod } from '@/features/streams/types'
import { newestUploads, splitBySource } from './split-vods'

const vod = (id: string, source: Vod['source']) => ({ id, source }) as Vod

describe('splitBySource', () => {
  it('separates broadcast recordings from uploads and keeps the order', () => {
    const { broadcasts, uploads } = splitBySource([vod('a', 'LIVE'), vod('b', 'UPLOAD'), vod('c', 'LIVE'), vod('d', 'UPLOAD')])
    expect(broadcasts.map((v) => v.id)).toEqual(['a', 'c'])
    expect(uploads.map((v) => v.id)).toEqual(['b', 'd'])
  })

  it('treats a VOD without source as a recording and copes with no data', () => {
    expect(splitBySource([vod('x', undefined)]).broadcasts).toHaveLength(1)
    expect(splitBySource(undefined)).toEqual({ broadcasts: [], uploads: [] })
  })
})

describe('newestUploads', () => {
  const pages: Record<string, { items: Vod[]; nextCursor: string | null }> = {
    first: { items: [vod('l1', 'LIVE'), vod('l2', 'LIVE'), vod('u1', 'UPLOAD')], nextCursor: 'p2' },
    p2: { items: [vod('l3', 'LIVE'), vod('u2', 'UPLOAD'), vod('u3', 'UPLOAD')], nextCursor: 'p3' },
    p3: { items: [vod('u4', 'UPLOAD')], nextCursor: null },
  }
  const fetchPage = (cursor: string | null) => Promise.resolve(pages[cursor ?? 'first'])

  it('reads further pages until it has enough uploads', async () => {
    expect((await newestUploads(fetchPage, 3)).map((v) => v.id)).toEqual(['u1', 'u2', 'u3'])
  })

  it('stops at the page limit and at the last page', async () => {
    expect((await newestUploads(fetchPage, 10, 2)).map((v) => v.id)).toEqual(['u1', 'u2', 'u3'])
    expect((await newestUploads(fetchPage, 10)).map((v) => v.id)).toEqual(['u1', 'u2', 'u3', 'u4'])
    expect(await newestUploads(() => Promise.resolve(null), 4)).toEqual([])
  })
})
