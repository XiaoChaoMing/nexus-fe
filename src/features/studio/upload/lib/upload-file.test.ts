import { describe, expect, it } from 'vitest'
import {
  checkVideoFiles,
  contentTypeOf,
  defaultDetails,
  detailsErrors,
  detailsPatch,
  formatBytesIn,
  middleEllipsis,
  reasonKey,
  remainingParts,
  secondsLeft,
  titleFromFileName,
  UPLOAD_MAX_BYTES,
  uploadErrorKey,
} from './upload-file'

const MB = 1024 ** 2

describe('file checks (before any byte is sent)', () => {
  it('accepts MP4 / MOV / MKV / WebM up to 2 GiB, whatever the case of the extension', () => {
    for (const name of ['a.mp4', 'b.MOV', 'c.mkv', 'd.WebM']) expect(checkVideoFiles([{ name, size: 412 * MB }])).toBeNull()
    expect(checkVideoFiles([{ name: 'big.mp4', size: UPLOAD_MAX_BYTES }])).toBeNull()
  })

  it('refuses other formats, files over 2 GiB, empty files and several files at once', () => {
    expect(checkVideoFiles([{ name: 'bai-giang.avi', size: MB }])).toBe('format')
    expect(checkVideoFiles([{ name: 'noext', size: MB }])).toBe('format')
    expect(checkVideoFiles([{ name: 'big.mp4', size: UPLOAD_MAX_BYTES + 1 }])).toBe('size')
    expect(checkVideoFiles([{ name: 'zero.mp4', size: 0 }])).toBe('empty')
    expect(checkVideoFiles([])).toBe('empty')
    expect(checkVideoFiles([{ name: 'a.mp4', size: 1 }, { name: 'b.mp4', size: 1 }])).toBe('many')
  })

  it('derives the content type from the extension', () => {
    expect(contentTypeOf('clip.MKV')).toBe('video/x-matroska')
    expect(contentTypeOf('iphone.mov')).toBe('video/quicktime')
    expect(contentTypeOf('x.bin')).toBe('application/octet-stream')
  })
})

describe('details form', () => {
  it('prefills the title from the file name', () => {
    expect(titleFromFileName('hoc-go-buoi-1.mp4')).toBe('hoc go buoi 1')
    expect(titleFromFileName('my__clip  final.webm')).toBe('my clip final')
    expect([...titleFromFileName(`${'á'.repeat(200)}.mp4`)]).toHaveLength(140)
    expect(defaultDetails('a.mp4')).toEqual({ title: 'a', description: '', categoryId: null, isMature: false, visibility: 'PUBLIC' })
  })

  it('validates title 1–140 (trimmed, counted in characters) and description ≤ 5000', () => {
    const ok = defaultDetails('hoc-go.mp4')
    expect(detailsErrors(ok)).toEqual({})
    expect(detailsErrors({ ...ok, title: '   ' })).toEqual({ title: true })
    expect(detailsErrors({ ...ok, title: 'ệ'.repeat(140) })).toEqual({})
    expect(detailsErrors({ ...ok, title: 'ệ'.repeat(141) })).toEqual({ title: true })
    expect(detailsErrors({ ...ok, description: 'x'.repeat(5001) })).toEqual({ description: true })
  })

  it('patches only what changed; clearing the category sends an empty string', () => {
    const before = { title: 'hoc go', description: '', categoryId: 'c1', isMature: false, visibility: 'PUBLIC' as const }
    expect(detailsPatch(before, before)).toEqual({})
    expect(detailsPatch(before, { ...before, title: ' Học Go buổi 1 ', categoryId: null, visibility: 'HIDDEN' })).toEqual({ title: 'Học Go buổi 1', categoryId: '', visibility: 'HIDDEN' })
  })
})

describe('progress text', () => {
  it('formats sizes in binary units with a decimal comma in Vietnamese', () => {
    expect(formatBytesIn('vi-VN', 412 * MB)).toBe('412 MB')
    expect(formatBytesIn('vi-VN', 1.2 * 1024 * MB)).toBe('1,2 GB')
    expect(formatBytesIn('vi-VN', 6.4 * MB)).toBe('6,4 MB')
    expect(formatBytesIn('en-US', 2.4 * 1024 * MB)).toBe('2.4 GB')
    expect(formatBytesIn('vi-VN', UPLOAD_MAX_BYTES)).toBe('2 GB')
  })

  it('estimates the time left from the speed', () => {
    expect(secondsLeft(152 * MB, 412 * MB, 6.4 * MB)).toBe(41)
    expect(secondsLeft(0, 10, null)).toBeNull()
    expect(remainingParts(41)).toEqual({ unit: 'sec', count: 41 })
    expect(remainingParts(150)).toEqual({ unit: 'min', count: 3 })
    expect(remainingParts(7200)).toEqual({ unit: 'hour', count: 2 })
  })

  it('cuts long file names in the middle', () => {
    expect(middleEllipsis('hoc-go-buoi-1.mp4', 40)).toBe('hoc-go-buoi-1.mp4')
    expect(middleEllipsis('hoc-go-buoi-1-goroutine-va-channel.mp4', 20)).toBe('hoc-go-bu…hannel.mp4')
  })
})

describe('error mapping', () => {
  it('maps server codes to dialog messages', () => {
    expect(uploadErrorKey('UPLOAD_LIMIT_REACHED', { limit: 'ACTIVE' })).toBe('limitActive')
    expect(uploadErrorKey('UPLOAD_LIMIT_REACHED', { limit: 'DAILY' })).toBe('limitDaily')
    expect(uploadErrorKey('FILE_TOO_LARGE')).toBe('size')
    expect(uploadErrorKey('UNSUPPORTED_FORMAT')).toBe('format')
    expect(uploadErrorKey('UPLOAD_EXPIRED')).toBe('expired')
    expect(uploadErrorKey('STORAGE_UNAVAILABLE')).toBe('storage')
    expect(uploadErrorKey('CHANNEL_SUSPENDED')).toBe('suspended')
    expect(uploadErrorKey('NETWORK_ERROR')).toBe('network')
    expect(uploadErrorKey('SOMETHING_NEW')).toBe('generic')
  })

  it('maps transcoding failure reasons to Studio lines', () => {
    expect(reasonKey('DURATION_TOO_LONG')).toBe('tooLong')
    expect(reasonKey('NO_VIDEO_STREAM')).toBe('noVideo')
    expect(reasonKey('FILE_CORRUPT')).toBe('corrupt')
    expect(reasonKey('UNSUPPORTED_FORMAT')).toBe('format')
    expect(reasonKey('STORAGE_ERROR')).toBe('failed')
    expect(reasonKey(null)).toBe('failed')
  })
})
