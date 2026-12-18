import type { TableHelperDefinition } from '@/types/table'
import { toHitHelper } from '@/lib/toHitHelper'

const TABLE_HELPERS: Record<string, TableHelperDefinition> = {
  'to-hit': {
    id: 'to-hit',
    calculate: toHitHelper,
  },
}

/** Returns the registered read-only calculator layer for a Table slug, if any. */
export function tableHelperForSlug(slug: string | null | undefined): TableHelperDefinition | null {
  if (!slug) return null
  return TABLE_HELPERS[slug] ?? null
}
