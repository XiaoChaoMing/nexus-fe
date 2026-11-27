import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { hasFfmpeg, SEED_CREATOR, SEED_PASSWORD } from './helpers.ts'
import { CreatorV4, signedIn } from './m4-helpers.ts'

/**
 * Video upload + ABR (web working plan 2026-11-02, backend §11): the seed creator picks a file in Studio → Nội dung →
 * the dialog starts the upload at once and shows the form → saves the details and closes it while the tray keeps
 * going → the row goes "Đang xử lý X%" → "Sẵn sàng" → the watch page shows "Video", "Đăng ngày …", the description and
 * no expiry line → the channel's Videos tab filtered on "Tải lên" lists it.
 * Needs the whole stack (stream-svc uploads + media-svc transcoding) and ffmpeg for the 5 s test clip.
 */

test.skip(!hasFfmpeg(), 'ffmpeg is needed to make the test clip')

/** A 5 s 640×360 test pattern with a tone (H.264 + AAC, faststart), made fresh for the run. */
function makeClip(dir: string): string {
  const out = join(dir, 'hoc-go-buoi-1.mp4')
  const res = spawnSync(
    'ffmpeg',
    [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30:duration=5',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=5',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', out,
    ],
    { stdio: 'ignore' },
  )
  expect(res.status, 'ffmpeg test clip').toBe(0)

  return out
}

test('refuses an unsupported file before sending anything', async ({ browser }) => {
  const ctx = await signedIn(browser, SEED_CREATOR, SEED_PASSWORD)
  const page = await ctx.newPage()
  await page.goto('/studio/content')
  await page.getByTestId('upload-open').click()
  const dialog = page.getByTestId('upload-dialog')
  let uploadCalls = 0
  page.on('request', (r) => {
    if (r.url().includes('/v1/studio/uploads')) uploadCalls++
  })
  await dialog.getByTestId('upload-file-input').setInputFiles({ name: 'bai-giang.avi', mimeType: 'video/x-msvideo', buffer: Buffer.alloc(1024) })
  await expect(dialog.getByTestId('upload-problem')).toHaveText('File “bai-giang.avi” không được hỗ trợ. Hãy chọn MP4, MOV, MKV hoặc WebM.')
  expect(uploadCalls).toBe(0)
  await ctx.close()
})

test('upload → processing → ready → watch page and channel Videos tab', async ({ browser }) => {
  test.setTimeout(420_000)
  const dir = mkdtempSync(join(tmpdir(), 'nxl-upload-'))
  const creator = await CreatorV4.open()
  let vodId = ''

  try {
    const clip = makeClip(dir)
    const channel = await creator.channel()
    const ctx = await signedIn(browser, SEED_CREATOR, SEED_PASSWORD)
    const page = await ctx.newPage()
    const title = `Học Go buổi 1 — E2E ${Date.now().toString(36)}`
    const description = 'Goroutine và channel. Mốc 00:03 kết thúc. Code: github.com/devkhoa/hoc-go'

    // 1. Pick the file: the session opens and the form shows at once, title prefilled from the file name.
    await page.goto('/studio/content')
    await page.getByTestId('upload-open').click()
    const dialog = page.getByTestId('upload-dialog')
    await dialog.getByTestId('upload-file-input').setInputFiles({ name: 'hoc-go-buoi-1.mp4', mimeType: 'video/mp4', buffer: readFileSync(clip) })
    await expect(dialog.getByTestId('upload-title')).toHaveValue('hoc go buoi 1')
    await expect(dialog.getByTestId('upload-file-row')).toBeVisible()

    // 2. Details, then "Lưu" (or "Xong" once a small clip has already finished — both save the details): the dialog
    // closes, the tray carries on (or already says it is done).
    await dialog.getByTestId('upload-title').fill(title)
    await dialog.getByTestId('upload-description').fill(description)
    await dialog.getByTestId(/^upload-(save|done)$/).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByTestId('upload-tray')).toBeVisible()
    await expect(page.getByTestId('upload-tray-title')).toHaveText(/Đã tải lên 1 video/, { timeout: 60_000 })

    // 3. The row is processing (polled every 3 s), then ready with a toast; the saved title reached the server.
    const row = page.getByTestId('studio-vod-row').filter({ hasText: title })
    await expect(row).toBeVisible({ timeout: 30_000 })
    vodId = (await row.getAttribute('data-vod')) ?? ''
    expect(vodId).not.toBe('')
    await expect(row).toHaveAttribute('data-status', 'READY', { timeout: 300_000 })
    // The row renders its status and badge twice (desktop columns, phone stack); only one is shown.
    await expect(row.getByTestId('video-status').filter({ visible: true })).toHaveText('Sẵn sàng')
    await expect(row.getByTestId('source-badge').filter({ visible: true })).toHaveText('Video')

    // 4. Watch page: "Video", "Đăng ngày …", the description, no expiry line, the player.
    await page.goto(`/vod/${vodId}`)
    await expect(page.getByTestId('source-badge')).toHaveText('Video')
    await expect(page.getByText(/^Đăng ngày \d{2}\/\d{2}\/\d{4}$/)).toBeVisible()
    await expect(page.getByTestId('vod-description')).toContainText('Goroutine và channel')
    await expect(page.getByTestId('vod-description').getByRole('link', { name: 'github.com/devkhoa/hoc-go' })).toBeVisible()
    await expect(page.getByTestId('vod-expiry')).toHaveCount(0)
    await expect(page.locator('video')).toBeVisible()

    // 5. Channel → Video, "Tải lên": the card is there with the "Video" badge and "Đăng …".
    await page.goto(`/c/${channel.handle}?tab=videos&source=upload`)
    const card = page.getByTestId('vod-card').filter({ hasText: title })
    await expect(card).toBeVisible()
    await expect(card).toHaveAttribute('data-source', 'UPLOAD')
    await expect(card).toContainText('Đăng')
    await page.getByRole('radio', { name: 'Phát trực tiếp' }).click()
    await expect(page.getByTestId('vod-card').filter({ hasText: title })).toHaveCount(0)
    await ctx.close()
  } finally {
    if (vodId) await creator.api.delete(`/v1/studio/vods/${vodId}`, { headers: creator.headers })
    await creator.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})
