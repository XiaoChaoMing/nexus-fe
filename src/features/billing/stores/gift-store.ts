import { create } from 'zustand'

/** A guest pressed "Tặng quà" and then signed in (`pendingAction = gift`): the dialog opens again on that channel. */
type GiftRequestState = {
  channelId: string | null
  request: (channelId: string) => void
  /** True once per request: the header and the chat input can both show a GiftButton for the same channel. */
  take: (channelId: string) => boolean
}

export const useGiftRequest = create<GiftRequestState>()((set, get) => ({
  channelId: null,
  request: (channelId) => set({ channelId }),
  take: (channelId) => {
    if (get().channelId !== channelId) return false
    set({ channelId: null })

    return true
  },
}))
