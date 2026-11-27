/** Pieces of a video description: plain text, a link (opened in a new tab), or a "12:30" timestamp (highlighted only — jumping is P1). */
export type DescriptionPart = { kind: 'text'; value: string } | { kind: 'link'; value: string; href: string } | { kind: 'time'; value: string }

// URL with a scheme or "www.", a bare domain followed by a path ("github.com/devkhoa/hoc-go"), or a timestamp.
const TOKEN = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"]*|\b(?:\d{1,2}:)?[0-5]?\d:[0-5]\d\b)/gi
const TRAILING = /[.,;:!?)\]}'"»”]+$/

function linkOf(raw: string): { value: string; href: string; rest: string } {
  const trail = raw.match(TRAILING)?.[0] ?? ''
  const value = trail ? raw.slice(0, -trail.length) : raw

  return { value, href: /^https?:\/\//i.test(value) ? value : `https://${value}`, rest: trail }
}

/** Splits a description into text, links and timestamps (newlines stay in the text parts). */
export function parseDescription(text: string): DescriptionPart[] {
  const parts: DescriptionPart[] = []
  const pushText = (value: string) => {
    if (!value) return
    const last = parts.at(-1)
    if (last?.kind === 'text') last.value += value
    else parts.push({ kind: 'text', value })
  }
  let at = 0
  for (const m of text.matchAll(TOKEN)) {
    const raw = m[0]
    const index = m.index ?? 0
    pushText(text.slice(at, index))
    if (/^\d/.test(raw) && !raw.includes('/')) {
      parts.push({ kind: 'time', value: raw })
    } else {
      const link = linkOf(raw)
      parts.push({ kind: 'link', value: link.value, href: link.href })
      pushText(link.rest)
    }
    at = index + raw.length
  }
  pushText(text.slice(at))

  return parts
}

/** More than three lines' worth: the page shows "Xem thêm". */
export function isLongDescription(text: string): boolean {
  return text.split('\n').length > 3 || text.length > 220
}
