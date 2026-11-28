import { anonId } from '@/features/streams/lib/anon-id'
import { configureRealtime } from '@/lib/realtime'

/** `/overlay/chat/:handle` and `/overlay/alerts/:handle`: pages loaded by OBS, without an account. */
export function isOverlayPath(pathname: string): boolean {
  return pathname === '/overlay' || pathname.startsWith('/overlay/')
}

/** The overlay connects as a read-only guest (`role: 'overlay'`): it is not counted as a viewer and cannot send. */
export function configureOverlayRealtime() {
  configureRealtime({
    getAuth: () => ({ token: null, anonId: anonId(), role: 'overlay' }),
    refreshAuth: async () => false,
  })
}
