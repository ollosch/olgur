import { ref } from 'vue'
import { defineStore } from 'pinia'

/**
 * Identity of one open reader. A handle is valid only while the store still
 * points at the same generation and its request signal has not been aborted.
 * Every asynchronous reader operation captures a handle and checks
 * `isCurrent()` before adopting a result, so a late response for an earlier
 * System can never write content or session UI state after another System has
 * opened.
 */
export interface ReaderSessionHandle {
  readonly id: number
  readonly systemId: string
  readonly signal: AbortSignal
}

export const useReaderSessionStore = defineStore('readerSession', () => {
  /** True until the opening content of the current System is ready to read. */
  const loading = ref(false)
  /** True while an explicit Draft/Released source change is in flight. */
  const switching = ref(false)
  /** True while the current session maintains its device copy. */
  const syncing = ref(false)
  /** True while an existing device copy is shown before a refresh lands. */
  const stale = ref(false)
  /** The current session's device-copy update failure, if any. */
  const syncError = ref<string | null>(null)

  const currentId = ref(0)
  const currentSystemId = ref<string | null>(null)

  let controller: AbortController | null = null
  let nextId = 0

  function handleFor(systemId: string): ReaderSessionHandle {
    return { id: currentId.value, systemId, signal: controller!.signal }
  }

  /**
   * Open a new reader session. Any requests belonging to the previous session
   * are aborted, and all session-scoped UI state is reset for the new System.
   */
  function begin(systemId: string): ReaderSessionHandle {
    controller?.abort()
    controller = new AbortController()
    currentId.value = ++nextId
    currentSystemId.value = systemId

    loading.value = true
    switching.value = false
    syncing.value = false
    stale.value = false
    syncError.value = null

    return handleFor(systemId)
  }

  /** Reuse the current session for this System, or open one when there is none. */
  function ensure(systemId: string): ReaderSessionHandle {
    return currentFor(systemId) ?? begin(systemId)
  }

  /** The current session handle for this System, if it is still open. */
  function currentFor(systemId: string): ReaderSessionHandle | null {
    if (!controller || controller.signal.aborted || currentSystemId.value !== systemId) return null
    return handleFor(systemId)
  }

  /** Whether a captured handle still identifies the active reader session. */
  function isCurrent(handle: ReaderSessionHandle | null | undefined): boolean {
    return handle != null && handle.id === currentId.value && !handle.signal.aborted
  }

  /** True while an explicit source change owns the reader. */
  function isCurrentSystem(systemId: string): boolean {
    return currentSystemId.value === systemId
  }

  /** Mark the current session's initial content ready. */
  function markLoaded(handle: ReaderSessionHandle): void {
    if (isCurrent(handle)) loading.value = false
  }

  /** End the session, aborting its requests without clearing loaded content. */
  function end(): void {
    controller?.abort()
    controller = null
    currentId.value = ++nextId
    currentSystemId.value = null
    loading.value = false
    switching.value = false
    syncing.value = false
    stale.value = false
    syncError.value = null
  }

  return {
    loading,
    switching,
    syncing,
    stale,
    syncError,
    currentSystemId,
    begin,
    ensure,
    currentFor,
    isCurrent,
    isCurrentSystem,
    markLoaded,
    end,
  }
})
