import { isUploaded, type Vod } from '@/features/streams/types'

/** Home rows: recordings of ended broadcasts (source LIVE) apart from uploaded videos, order kept. */
export function splitBySource(vods: Vod[] | undefined): { broadcasts: Vod[]; uploads: Vod[] } {
  const list = vods ?? []

  return { broadcasts: list.filter((v) => !isUploaded(v)), uploads: list.filter(isUploaded) }
}

type VodPage = { items: Vod[]; nextCursor: string | null }

/**
 * Newest uploaded videos, reading `GET /v1/vods` page by page: the list mixes both sources and has no source filter,
 * so recent broadcasts can fill a whole page. Stops at `want` uploads or after `maxPages` pages.
 */
export async function newestUploads(fetchPage: (cursor: string | null) => Promise<VodPage | null>, want: number, maxPages = 3): Promise<Vod[]> {
  const out: Vod[] = []
  let cursor: string | null = null
  for (let page = 0; page < maxPages && out.length < want; page++) {
    const res = await fetchPage(cursor)
    out.push(...(res?.items ?? []).filter(isUploaded))
    cursor = res?.nextCursor ?? null
    if (!cursor) break
  }

  return out.slice(0, want)
}
