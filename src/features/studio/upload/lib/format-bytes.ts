import { formatBytesIn } from '@/features/studio/upload/lib/upload-file'
import { currentLocale } from '@/i18n'

/** "412 MB" / "1,2 GB" in the current UI language. */
export function formatBytes(bytes: number): string {
  return formatBytesIn(currentLocale(), bytes)
}
