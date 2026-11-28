import { useQuery } from '@tanstack/react-query'
import { channelsApi } from '@/features/channels/api/channels-api'

const POLL_MS = 5000

/**
 * The channel behind the overlay pages (`/overlay/<kind>/:handle`) and the stream it is broadcasting now. Polls while the channel is
 * offline (and slowly while live) so the overlay picks up a new stream without OBS reloading the source.
 */
export function useOverlayChannel(handle: string | undefined) {
  const q = useQuery({
    queryKey: ['overlay', 'channel', handle],
    queryFn: () => channelsApi.profile(handle ?? ''),
    enabled: Boolean(handle),
    retry: 1,
    refetchInterval: (query) => (query.state.data?.currentStreamId ? POLL_MS * 6 : POLL_MS),
  })

  return {
    channelId: q.data?.id ?? null,
    streamId: q.data?.currentStreamId ?? null,
    notFound: q.isError,
  }
}
