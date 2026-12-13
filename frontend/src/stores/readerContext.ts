import { ref } from 'vue'
import { defineStore } from 'pinia'
import { loadString, saveItem } from '@/lib/storage'
import type { BookmarkEntry } from '@/types/domain'

/**
 * Device-local reading context for one System: the last selected Module and the
 * last saved Rule bookmarks. Membership config is the authoritative source while
 * an account is loaded; this copy keeps the signed-out and offline reader in the
 * same browsing context and lets it show earlier bookmarks read-only.
 */
export interface DeviceReaderContext {
  selectedModuleId: string | null
  bookmarks: BookmarkEntry[]
}

const STORAGE_KEY = 'reader.context'

function loadContexts(): Record<string, DeviceReaderContext> {
  let parsed: unknown
  try {
    parsed = JSON.parse(loadString(STORAGE_KEY, '{}'))
  } catch {
    return {}
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}

  const contexts: Record<string, DeviceReaderContext> = {}
  for (const [systemId, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue
    const candidate = value as { selectedModuleId?: unknown; bookmarks?: unknown }
    contexts[systemId] = {
      selectedModuleId:
        typeof candidate.selectedModuleId === 'string' ? candidate.selectedModuleId : null,
      bookmarks: Array.isArray(candidate.bookmarks)
        ? candidate.bookmarks.filter(
            (entry): entry is BookmarkEntry =>
              !!entry &&
              typeof entry === 'object' &&
              (entry as BookmarkEntry).type === 'rule' &&
              typeof (entry as BookmarkEntry).id === 'string',
          )
        : [],
    }
  }
  return contexts
}

export const useReaderContextStore = defineStore('readerContext', () => {
  const contexts = ref<Record<string, DeviceReaderContext>>(loadContexts())

  function selectedModuleId(systemId: string | null): string | null {
    if (!systemId) return null
    return contexts.value[systemId]?.selectedModuleId ?? null
  }

  function bookmarks(systemId: string | null): BookmarkEntry[] {
    if (!systemId) return []
    return contexts.value[systemId]?.bookmarks ?? []
  }

  function remember(systemId: string, context: DeviceReaderContext): void {
    contexts.value = { ...contexts.value, [systemId]: context }
    saveItem(STORAGE_KEY, JSON.stringify(contexts.value))
  }

  return {
    contexts,
    selectedModuleId,
    bookmarks,
    remember,
  }
})
