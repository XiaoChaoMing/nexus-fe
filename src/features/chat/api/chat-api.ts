import { apiRequest } from '@/lib/api-client'
import { CHAT_LIMITS } from '@/features/chat/lib/constants'
import { parseEmotes, parseHistory, parseSettings } from '@/features/chat/lib/parse'
import type { ChatMessage, ChatSettings, ChatSettingsInput, Emote } from '@/features/chat/types'

const enc = encodeURIComponent

/** chat-svc REST (TSD GĐ3 §5.2), through the same origin as the rest of `/v1`. */
export const chatApi = {
  /** The latest messages, oldest first in the result. */
  history: async (streamId: string, limit: number = CHAT_LIMITS.historyOnJoin): Promise<ChatMessage[]> =>
    parseHistory(await apiRequest<unknown>(`/v1/chat/rooms/${enc(streamId)}/messages?limit=${limit}`)),
  /** Global emotes, plus the channel's own (with `tierRequired`) when `channelId` is given (GĐ6). */
  emotes: async (channelId?: string | null): Promise<Emote[]> =>
    parseEmotes(await apiRequest<unknown>(channelId ? `/v1/chat/emotes?channelId=${enc(channelId)}` : '/v1/chat/emotes')),
  settings: async (channelId: string): Promise<ChatSettings> => parseSettings(await apiRequest<unknown>(`/v1/channels/${enc(channelId)}/chat-settings`)),
  updateSettings: async (channelId: string, mode: ChatSettingsInput): Promise<ChatSettings> =>
    parseSettings(await apiRequest<unknown>(`/v1/channels/${enc(channelId)}/chat-settings`, { method: 'PUT', body: mode, auth: true })),
}
