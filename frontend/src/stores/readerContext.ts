import { ref } from 'vue'
import { defineStore } from 'pinia'
import { loadString, saveItem } from '@/lib/storage'
import type { BookmarkEntry, ContentMode } from '@/types/domain'

/**
 * Device-local reading context for one System: the last selected Module, the
 * last selected content source, the last saved Rule bookmarks, and the last
 * saved SOP hidden topics. It keeps the signed-out and offline reader in the
 * same browsing context and lets it show earlier bookmarks read-only.
 */
export interface DeviceReaderContext {
  selectedModuleId: string | null
  /** Last source the reader selected for this System. `null` when never chosen. */
  sourceMode?: ContentMode | null
  bookmarks: BookmarkEntry[]
  /** SOP topic slugs hidden on this device, restored when offline. */
  hiddenTopics?: string[]
}

interface ReaderSession extends DeviceReaderContext {
  systemId: string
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
    const candidate = value as {
      selectedModuleId?: unknown
      sourceMode?: unknown
      bookmarks?: unknown
      hiddenTopics?: unknown
    }
    contexts[systemId] = {
      selectedModuleId:
        typeof candidate.selectedModuleId === 'string' ? candidate.selectedModuleId : null,
      sourceMode:
        candidate.sourceMode === 'draft' || candidate.sourceMode === 'release'
          ? candidate.sourceMode
          : null,
      bookmarks: Array.isArray(candidate.bookmarks)
        ? candidate.bookmarks.filter(
            (entry): entry is BookmarkEntry =>
              !!entry &&
              typeof entry === 'object' &&
              (entry as BookmarkEntry).type === 'rule' &&
              typeof (entry as BookmarkEntry).id === 'string',
          )
        : [],
      hiddenTopics: Array.isArray(candidate.hiddenTopics)
        ? candidate.hiddenTopics.filter((slug): slug is string => typeof slug === 'string')
        : [],
    }
  }
  return contexts
}

export const useReaderContextStore = defineStore('readerContext', () => {
  const contexts = ref<Record<string, DeviceReaderContext>>(loadContexts())
  // The context the current reader session started with. It deliberately does
  // not follow later membership responses, so signing in or reconnecting cannot
  // reset the open browsing context. Explicit player actions update both this
  // session and the saved device copy.
  const session = ref<ReaderSession | null>(null)

  function savedContext(systemId: string | null): DeviceReaderContext {
    if (!systemId) {
      return { selectedModuleId: null, sourceMode: null, bookmarks: [], hiddenTopics: [] }
    }
    return (
      contexts.value[systemId] ?? {
        selectedModuleId: null,
        sourceMode: null,
        bookmarks: [],
        hiddenTopics: [],
      }
    )
  }

  function hasSavedContext(systemId: string): boolean {
    return contexts.value[systemId] !== undefined
  }

  /** Session selection, or `undefined` when this System has no active session. */
  function sessionSelectedModuleId(systemId: string | null): string | null | undefined {
    if (!systemId || session.value?.systemId !== systemId) return undefined
    return session.value.selectedModuleId
  }

  /** Session bookmarks, or `undefined` when this System has no active session. */
  function sessionBookmarks(systemId: string | null): BookmarkEntry[] | undefined {
    if (!systemId || session.value?.systemId !== systemId) return undefined
    return session.value.bookmarks
  }

  /** Session SOP hidden topics, or `undefined` when this System has no active session. */
  function sessionHiddenTopics(systemId: string | null): string[] | undefined {
    if (!systemId || session.value?.systemId !== systemId) return undefined
    return session.value.hiddenTopics ?? []
  }

  /**
   * Start a reader session from the given context. Re-entering the same System
   * keeps the existing session, so a later membership response cannot reset it.
   */
  function beginSession(systemId: string, context: DeviceReaderContext): void {
    if (session.value?.systemId === systemId) return
    session.value = { systemId, ...context, hiddenTopics: context.hiddenTopics ?? [] }
  }

  function endSession(): void {
    session.value = null
  }

  function updateSaved(systemId: string, context: DeviceReaderContext): void {
    const normalized = { ...context, hiddenTopics: context.hiddenTopics ?? [] }
    contexts.value = { ...contexts.value, [systemId]: normalized }
    saveItem(STORAGE_KEY, JSON.stringify(contexts.value))
  }

  function setSelectedModuleId(systemId: string, moduleId: string | null): void {
    const current = savedContext(systemId)
    updateSaved(systemId, { ...current, selectedModuleId: moduleId })
    if (session.value?.systemId === systemId) {
      session.value = { ...session.value, selectedModuleId: moduleId }
    }
  }

  function setBookmarks(systemId: string, bookmarks: BookmarkEntry[]): void {
    const current = savedContext(systemId)
    updateSaved(systemId, { ...current, bookmarks })
    if (session.value?.systemId === systemId) {
      session.value = { ...session.value, bookmarks }
    }
  }

  function setSourceMode(systemId: string, sourceMode: ContentMode): void {
    const current = savedContext(systemId)
    updateSaved(systemId, { ...current, sourceMode })
    if (session.value?.systemId === systemId) {
      session.value = { ...session.value, sourceMode }
    }
  }

  function setHiddenTopics(systemId: string, hiddenTopics: string[]): void {
    const current = savedContext(systemId)
    updateSaved(systemId, { ...current, hiddenTopics })
    if (session.value?.systemId === systemId) {
      session.value = { ...session.value, hiddenTopics }
    }
  }

  function selectedModuleId(systemId: string | null): string | null {
    return savedContext(systemId).selectedModuleId
  }

  /** Last source explicitly selected for this System, or `null` if none yet. */
  function sourceMode(systemId: string | null): ContentMode | null {
    return savedContext(systemId).sourceMode ?? null
  }

  function bookmarks(systemId: string | null): BookmarkEntry[] {
    return savedContext(systemId).bookmarks
  }

  function hiddenTopics(systemId: string | null): string[] {
    return savedContext(systemId).hiddenTopics ?? []
  }

  /** Persist a device copy without touching the active session. */
  function remember(systemId: string, context: DeviceReaderContext): void {
    updateSaved(systemId, context)
  }

  return {
    contexts,
    session,
    savedContext,
    hasSavedContext,
    sessionSelectedModuleId,
    sessionBookmarks,
    sessionHiddenTopics,
    beginSession,
    endSession,
    setSelectedModuleId,
    setBookmarks,
    setSourceMode,
    setHiddenTopics,
    selectedModuleId,
    sourceMode,
    bookmarks,
    hiddenTopics,
    remember,
  }
})
