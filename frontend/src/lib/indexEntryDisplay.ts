import type { IndexEntry, Module } from '@/types/domain'

/**
 * The source-Module label for an Index entry, or null when it is not needed.
 *
 * Duplicate terms across Modules stay distinguishable, so a label appears only
 * when the given candidate entries span more than one Module. The label is the
 * Module name, falling back to the id when Module metadata is unavailable.
 */
export function indexEntryModuleLabel(
  entry: IndexEntry,
  entries: readonly IndexEntry[],
  moduleById: ReadonlyMap<string, Module>,
): string | null {
  const moduleIds = new Set(entries.map((candidate) => candidate.module_id))
  if (moduleIds.size < 2) return null
  return moduleById.get(entry.module_id)?.name ?? entry.module_id
}
