import { loadString, saveItem } from '@/lib/storage'

/**
 * Device-local collapsed folder state for the Formation Manager. This is UI
 * preference only and intentionally lives outside Formation state documents.
 */
export const FORMATION_FOLDER_COLLAPSE_STORAGE_KEY =
  'settings.formationManager.collapsedFolders'

export interface CollapsedFormationFolders {
  folders: string[]
  unfiled: boolean
}

interface StoredCollapsedFolders {
  [sideId: string]: CollapsedFormationFolders
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readAll(): StoredCollapsedFolders {
  const raw = loadString(FORMATION_FOLDER_COLLAPSE_STORAGE_KEY, '')
  if (!raw) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {}
  }
  if (!isRecord(parsed)) return {}

  const result: StoredCollapsedFolders = {}
  for (const [sideId, value] of Object.entries(parsed)) {
    if (!isRecord(value)) continue
    const folders = Array.isArray(value['folders'])
      ? [...new Set(value['folders'].filter((name): name is string => typeof name === 'string' && name.length > 0))]
      : []
    result[sideId] = {
      folders,
      unfiled: value['unfiled'] === true,
    }
  }
  return result
}

export function loadCollapsedFormationFolders(sideId: string): CollapsedFormationFolders {
  const stored = readAll()[sideId]
  return stored
    ? { folders: [...stored.folders], unfiled: stored.unfiled }
    : { folders: [], unfiled: false }
}

export function saveCollapsedFormationFolders(
  sideId: string,
  state: CollapsedFormationFolders,
): void {
  const all = readAll()
  all[sideId] = {
    folders: [...new Set(state.folders)],
    unfiled: state.unfiled,
  }
  saveItem(FORMATION_FOLDER_COLLAPSE_STORAGE_KEY, JSON.stringify(all))
}
