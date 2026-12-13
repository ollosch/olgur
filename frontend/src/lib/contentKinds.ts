/** Every Draft content kind, declared once for the reader and the cache. */
export const CONTENT_KINDS = ['rules', 'index', 'game-data'] as const

export type ContentKind = (typeof CONTENT_KINDS)[number]

/**
 * The Draft collection endpoint for one kind. The reader's content-kind
 * adapters and the Draft cache sync both read this route, so it is built once
 * here rather than in each path.
 */
export function draftCollectionUrl(
  systemId: string,
  moduleId: string,
  kind: ContentKind,
): string {
  const suffix = kind === 'index' ? 'index-entries' : kind
  return `/systems/${systemId}/modules/${moduleId}/${suffix}`
}
