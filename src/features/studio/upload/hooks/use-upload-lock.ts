import { useStudioChannel, useStudioVodCount } from '@/features/studio/hooks/use-studio-data'
import { UPLOAD_MAX_ACTIVE } from '@/features/studio/upload/lib/upload-file'
import { inFlight, useUploadStore } from '@/features/studio/upload/upload-store'

export type UploadLock = 'suspended' | 'limit' | null

/**
 * Why "Tải video lên" is locked: a suspended channel, or 3 videos already uploading here or processing on the server
 * (UP-Q4; the server checks again and answers UPLOAD_LIMIT_REACHED).
 */
export function useUploadLock(): UploadLock {
  const channel = useStudioChannel()
  const processing = useStudioVodCount('PROCESSING')
  const local = useUploadStore((s) => inFlight(s.items).length)

  if (channel.data?.status === 'SUSPENDED') return 'suspended'
  if (local + (processing.data?.count ?? 0) >= UPLOAD_MAX_ACTIVE) return 'limit'

  return null
}
