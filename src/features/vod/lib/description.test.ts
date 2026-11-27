import { describe, expect, it } from 'vitest'
import { isLongDescription, parseDescription } from './description'

describe('video description', () => {
  it('finds links (with or without a scheme) and timestamps', () => {
    expect(parseDescription('Mốc 04:15 Goroutine, 1:02:30 tổng kết. Code: github.com/devkhoa/hoc-go, xem https://go.dev/doc.')).toEqual([
      { kind: 'text', value: 'Mốc ' },
      { kind: 'time', value: '04:15' },
      { kind: 'text', value: ' Goroutine, ' },
      { kind: 'time', value: '1:02:30' },
      { kind: 'text', value: ' tổng kết. Code: ' },
      { kind: 'link', value: 'github.com/devkhoa/hoc-go', href: 'https://github.com/devkhoa/hoc-go' },
      { kind: 'text', value: ', xem ' },
      { kind: 'link', value: 'https://go.dev/doc', href: 'https://go.dev/doc' },
      { kind: 'text', value: '.' },
    ])
  })

  it('keeps plain text and newlines as they are', () => {
    expect(parseDescription('Dòng 1\nDòng 2')).toEqual([{ kind: 'text', value: 'Dòng 1\nDòng 2' }])
    expect(parseDescription('')).toEqual([])
  })

  it('offers "Xem thêm" past three lines', () => {
    expect(isLongDescription('a\nb\nc')).toBe(false)
    expect(isLongDescription('a\nb\nc\nd')).toBe(true)
    expect(isLongDescription('x'.repeat(300))).toBe(true)
  })
})
