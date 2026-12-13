import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { isCancellation } from '@/lib/http'

/**
 * How a run uses the session. The mode decides which session UI flag the run
 * owns: `open` owns `loading`, `switch` owns `switching`, `sync` owns
 * `syncing`, and `background` owns no flag.
 */
export type ReaderRunMode = 'open' | 'switch' | 'sync' | 'background'

/**
 * The session-scoped operation context handed to a run. It carries the one
 * request signal for the active reader and the only accepted way to report or
 * clear session UI state. Every write is guarded by the session's single
 * staleness rule, so a late operation can never touch a newer reader.
 */
export interface ReaderRunContext {
  readonly signal: AbortSignal
  /** Whether this run still belongs to the active reader session. */
  isCurrent(): boolean
  /** Report the opening content of the current System as ready to read. */
  ready(): void
  /** Mark the visible content as an out-of-date copy saved on this device. */
  markStale(): void
  /** Clear the saved-copy marker. */
  clearStale(): void
  /** Report a device-copy update failure for the current System. */
  reportSyncError(message: string): void
  /** Clear the current System's device-copy update failure. */
  clearSyncError(): void
}

/** The one open reader. Its controller is the single staleness identity. */
interface ActiveSession {
  readonly systemId: string
  readonly controller: AbortController
}

export const useReaderSessionStore = defineStore('readerSession', () => {
  /** True until the opening content of the current System is ready to read. */
  const loadingState = ref(false)
  /** True while an explicit Draft/Released source change is in flight. */
  const switchingState = ref(false)
  /** True while the current session maintains its device copy. */
  const syncingState = ref(false)
  /** True while an existing device copy is shown before a refresh lands. */
  const staleState = ref(false)
  /** The current session's device-copy update failure, if any. */
  const syncErrorState = ref<string | null>(null)

  // Readable by the UI, writeable only through operated runs.
  const loading = computed((): boolean => loadingState.value)
  const switching = computed((): boolean => switchingState.value)
  const syncing = computed((): boolean => syncingState.value)
  const stale = computed((): boolean => staleState.value)
  const syncError = computed((): string | null => syncErrorState.value)

  let active: ActiveSession | null = null

  function resetUiState(showLoading: boolean): void {
    loadingState.value = showLoading
    switchingState.value = false
    syncingState.value = false
    staleState.value = false
    syncErrorState.value = null
  }

  /**
   * Start a new reader generation and abort every request belonging to the
   * previous one. This is the only place a session identity is created.
   */
  function startSession(systemId: string, showLoading: boolean): ActiveSession {
    active?.controller.abort()
    active = { systemId, controller: new AbortController() }
    resetUiState(showLoading)
    return active
  }

  function isCurrentSession(session: ActiveSession): boolean {
    return active === session && !session.controller.signal.aborted
  }

  function contextFor(session: ActiveSession): ReaderRunContext {
    const isCurrent = (): boolean => isCurrentSession(session)
    return {
      signal: session.controller.signal,
      isCurrent,
      ready: (): void => {
        if (isCurrent()) loadingState.value = false
      },
      markStale: (): void => {
        if (isCurrent()) staleState.value = true
      },
      clearStale: (): void => {
        if (isCurrent()) staleState.value = false
      },
      reportSyncError: (message: string): void => {
        if (isCurrent()) syncErrorState.value = message
      },
      clearSyncError: (): void => {
        if (isCurrent()) syncErrorState.value = null
      },
    }
  }

  /**
   * Open a new reader session. Any requests belonging to the previous session
   * are aborted, and all session-scoped UI state is reset for the new System.
   */
  function open(systemId: string): void {
    startSession(systemId, true)
  }

  function ensureSession(systemId: string, mode: ReaderRunMode): ActiveSession {
    if (active && !active.controller.signal.aborted && active.systemId === systemId) return active
    return startSession(systemId, mode === 'open')
  }

  /** Whether the draft session belongs to a different System than this run. */
  function hasActiveSessionForOtherSystem(systemId: string): boolean {
    return active !== null && !active.controller.signal.aborted && active.systemId !== systemId
  }

  /**
   * Run one operation against the active session for this System, opening a
   * session when none is open. The run owns its mode's UI flag while it lives,
   * and only while its session stays current. A superseded run resolves to
   * `undefined` instead of returning a late value to its caller.
   *
   * Background work never takes over another System's draft reader: when a
   * session for a different System is active, a background run resolves to
   * `undefined` without opening a session or resetting UI state. Only an
   * explicit open, switch, or sync may replace the active session.
   */
  function run<T>(
    systemId: string,
    mode: ReaderRunMode,
    operation: (context: ReaderRunContext) => Promise<T> | T,
  ): Promise<T | undefined> {
    if (mode === 'background' && hasActiveSessionForOtherSystem(systemId)) {
      return Promise.resolve(undefined)
    }

    const session = ensureSession(systemId, mode)
    const context = contextFor(session)

    if (mode === 'switch') switchingState.value = true
    else if (mode === 'sync') syncingState.value = true

    const finish = (): void => {
      if (!context.isCurrent()) return
      if (mode === 'open') loadingState.value = false
      else if (mode === 'switch') switchingState.value = false
      else if (mode === 'sync') syncingState.value = false
    }

    return (async (): Promise<T | undefined> => {
      try {
        const result = await operation(context)
        return context.isCurrent() ? result : undefined
      } catch (error) {
        // A deliberate abort or cancellation belongs to the session that
        // replaced this one, never to the caller as a failure.
        if (!context.isCurrent() || isCancellation(error)) return undefined
        throw error
      } finally {
        finish()
      }
    })()
  }

  /** End the session, aborting its requests without clearing loaded content. */
  function end(): void {
    active?.controller.abort()
    active = null
    resetUiState(false)
  }

  return {
    // Session-scoped UI state, readable but not writable by callers.
    loading,
    switching,
    syncing,
    stale,
    syncError,
    // Operations.
    open,
    run,
    end,
  }
})
