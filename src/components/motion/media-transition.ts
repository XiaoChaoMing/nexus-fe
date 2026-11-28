import type { CSSProperties, MouseEvent } from 'react'

/** Shared-element name linking a thumbnail to the player it opens (View Transitions; ignored where unsupported). */
export function mediaTransitionName(id: string): string {
  return `media-${id}`
}

/** Static part of both ends: the `media` class picks up the morph timing in index.css. */
export const MEDIA_TRANSITION: CSSProperties = { viewTransitionClass: 'media' }

/**
 * Names the clicked card's frame only, right before the router starts the transition: the same stream can sit in two
 * rows of one page and duplicate names would cancel the transition. Modified clicks open a tab and keep no name.
 */
export function nameMediaFrame(e: MouseEvent, frame: HTMLElement | null, id: string): void {
  if (!frame || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  frame.style.viewTransitionName = mediaTransitionName(id)
}
