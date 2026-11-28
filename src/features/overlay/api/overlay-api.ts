import { parseOverlaySettings } from '@/features/overlay/lib/parse'
import type { OverlaySettings } from '@/features/overlay/types'
import { apiRequest } from '@/lib/api-client'

const enc = encodeURIComponent

export type TestGiftBody = { username?: string; itemName?: string; icon?: string; quantity?: number; total?: number; message?: string | null }

/** chat-svc: overlay look (public to read, owner/admin to write) and the Studio test alert. */
export const overlayApi = {
  get: async (channelId: string): Promise<OverlaySettings> => parseOverlaySettings(await apiRequest<unknown>(`/v1/channels/${enc(channelId)}/overlay-settings`)),
  update: async (channelId: string, settings: OverlaySettings): Promise<OverlaySettings> =>
    parseOverlaySettings(await apiRequest<unknown>(`/v1/channels/${enc(channelId)}/overlay-settings`, { method: 'PUT', body: settings, auth: true })),
  /** The server publishes a demo gift on the overlay topic (1 per second per channel). */
  testGift: (channelId: string, body: TestGiftBody = {}) => apiRequest<void>(`/v1/channels/${enc(channelId)}/overlay-test`, { method: 'POST', body, auth: true }),
}
