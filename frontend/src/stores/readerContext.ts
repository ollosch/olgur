import { ref } from 'vue'
import { defineStore } from 'pinia'
import { loadString, saveItem } from '@/lib/storage'
import {
  defaultTerrainChartPreferences,
  normalizeTerrainChartPreferences,
  type TerrainChartPreferences,
} from '@/tools/terrain-chart/lib/terrainChartPreferences'
import type { BookmarkEntry, ContentMode } from '@/types/domain'

/**
 * Device-local reading context for one System: the last selected Module, the
 * last selected content source, the last saved Rule bookmarks, the last
 * saved SOP hidden topics, and the last Terrain Effects Chart preferences. It
 * keeps the signed-out and offline reader in the same browsing context and
 * lets it show earlier bookmarks read-only.
 */
export interface DeviceReaderContext {
  selectedModuleId: string | null
  /** Last source the reader selected for this System. `null` when never chosen. */
  sourceMode: ContentMode | null
  bookmarks: BookmarkEntry[]
  /** SOP topic slugs hidden on this device, restored when offline. */
  hiddenTopics: string[]
  /** Terrain Effects Chart working preferences on this device, restored when offline. */
  terrainChart: TerrainChartPreferences
}

interface ReaderSession extends DeviceReaderContext {
  systemId: string
}

const STORAGE_KEY = 'reader.context'

function defaultDeviceContext(): DeviceReaderContext {
  return {
    selectedModuleId: null,
    sourceMode: null,
    bookmarks: [],
    hiddenTopics: [],
    terrainChart: defaultTerrainChartPreferences(),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isContentMode(value: unknown): value is ContentMode {
  return value === 'draft' || value === 'release'
}

function isBookmarkEntry(value: unknown): value is BookmarkEntry {
  if (!isRecord(value)) return false
  return (
    value['type'] === 'rule' &&
    typeof value['id'] === 'string' &&
    isContentMode(value['mode']) &&
    typeof value['label'] === 'string' &&
    (value['sublabel'] === null || typeof value['sublabel'] === 'string')
  )
}

function isTerrainChartPreferences(value: unknown): value is TerrainChartPreferences {
  if (!isRecord(value)) return false
  return (
    typeof value['pto'] === 'boolean' &&
    typeof value['dto'] === 'boolean' &&
    Array.isArray(value['bookmarks']) &&
    value['bookmarks'].every((id) => typeof id === 'string')
  )
}

function parseStoredContext(value: unknown): DeviceReaderContext | null {
  if (!isRecord(value)) return null
  const selectedModuleId = value['selectedModuleId']
  const sourceMode = value['sourceMode']
  const bookmarks = value['bookmarks']
  const hiddenTopics = value['hiddenTopics']
  const terrainChart = value['terrainChart']
  if (
    !(selectedModuleId === null || typeof selectedModuleId === 'string') ||
    !(sourceMode === null || isContentMode(sourceMode)) ||
    !Array.isArray(bookmarks) ||
    !bookmarks.every(isBookmarkEntry) ||
    !Array.isArray(hiddenTopics) ||
    !hiddenTopics.every((slug) => typeof slug === 'string') ||
    !isTerrainChartPreferences(terrainChart)
  ) {
    return null
  }
  return {
    selectedModuleId,
    sourceMode,
    bookmarks,
    hiddenTopics,
    terrainChart: normalizeTerrainChartPreferences(terrainChart),
  }
}

function loadContexts(): Record<string, DeviceReaderContext> {
  let parsed: unknown
  try {
    parsed = JSON.parse(loadString(STORAGE_KEY, '{}'))
  } catch {
    return {}
  }
  if (!isRecord(parsed)) return {}

  const contexts: Record<string, DeviceReaderContext> = {}
  for (const [systemId, value] of Object.entries(parsed)) {
    const context = parseStoredContext(value)
    if (context) contexts[systemId] = context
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
      return defaultDeviceContext()
    }
    return contexts.value[systemId] ?? defaultDeviceContext()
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
    return session.value.hiddenTopics
  }

  /** Session TEC preferences, or `undefined` when this System has no active session. */
  function sessionTerrainChart(systemId: string | null): TerrainChartPreferences | undefined {
    if (!systemId || session.value?.systemId !== systemId) return undefined
    return session.value.terrainChart
  }

  /**
   * Start a reader session from the given context. Re-entering the same System
   * keeps the existing session, so a later membership response cannot reset it.
   */
  function beginSession(systemId: string, context: DeviceReaderContext): void {
    if (session.value?.systemId === systemId) return
    session.value = {
      systemId,
      ...context,
      terrainChart: normalizeTerrainChartPreferences(context.terrainChart),
    }
  }

  function endSession(): void {
    session.value = null
  }

  function updateSaved(systemId: string, context: DeviceReaderContext): void {
    const normalized = {
      ...context,
      terrainChart: normalizeTerrainChartPreferences(context.terrainChart),
    }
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

  function setTerrainChart(systemId: string, terrainChart: TerrainChartPreferences): void {
    const normalized = normalizeTerrainChartPreferences(terrainChart)
    const current = savedContext(systemId)
    updateSaved(systemId, { ...current, terrainChart: normalized })
    if (session.value?.systemId === systemId) {
      session.value = { ...session.value, terrainChart: normalized }
    }
  }

  function selectedModuleId(systemId: string | null): string | null {
    return savedContext(systemId).selectedModuleId
  }

  /** Last source explicitly selected for this System, or `null` if none yet. */
  function sourceMode(systemId: string | null): ContentMode | null {
    return savedContext(systemId).sourceMode
  }

  function bookmarks(systemId: string | null): BookmarkEntry[] {
    return savedContext(systemId).bookmarks
  }

  function hiddenTopics(systemId: string | null): string[] {
    return savedContext(systemId).hiddenTopics
  }

  function terrainChart(systemId: string | null): TerrainChartPreferences {
    return savedContext(systemId).terrainChart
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
    sessionTerrainChart,
    beginSession,
    endSession,
    setSelectedModuleId,
    setBookmarks,
    setSourceMode,
    setHiddenTopics,
    setTerrainChart,
    selectedModuleId,
    sourceMode,
    bookmarks,
    hiddenTopics,
    terrainChart,
    remember,
  }
})
