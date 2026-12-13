import { ref } from 'vue'
import { defineStore } from 'pinia'
import { isCancellation } from '@/lib/http'
import { useContentStore } from '@/stores/content'
import type { CacheSyncOutcome } from '@/stores/cacheStore'
import { useHistoryStore } from '@/stores/history'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useProofreadStore } from '@/stores/proofread'
import { useReaderSessionStore } from '@/stores/readerSession'
import type { ReaderRunContext } from '@/stores/readerSession'
import { useSystemStore } from '@/stores/system'

/**
 * What an entry actually delivered. `complete` means readable content is
 * loaded with no content or cache failure; it may be content already loaded in
 * this session rather than a fresh server copy. `saved-copy` means a copy
 * already saved on the device (or content already loaded this session) is
 * shown, including while its refresh is still pending or after it failed.
 * `partial` means some content or cache work failed while some content is
 * usable. `failed` means the System was opened but no usable content or Modules
 * exist. `unavailable` means there was no saved copy and nothing could be
 * loaded at all.
 */
export type ReaderEntryOutcome = 'complete' | 'saved-copy' | 'partial' | 'failed' | 'unavailable'

export interface ReaderEntryOptions {
  /**
   * Retry the current entry from its failed state. Reuses the open session and
   * the loaded reader, so a Live/Draft editor and its unsaved input survive.
   */
  retry?: boolean
}

/** Where the server refresh of a shown device copy stands. */
type RefreshState = 'pending' | 'ok' | 'failed'

/**
 * Opening a System: local-first content, an optional background refresh that
 * adopts only successfully written content, and the proofreading status. This
 * is the one operation the reader view awaits for mount, direct System changes,
 * and both explicit Retry actions.
 */
export const useReaderEntryStore = defineStore('readerEntry', () => {
  const contentStore = useContentStore()
  const systemStore = useSystemStore()
  const historyStore = useHistoryStore()
  const proofreadStore = useProofreadStore()
  const panelStore = useLeftPanelStore()
  const readerSession = useReaderSessionStore()

  /** The outcome of the most recent entry for the open System. */
  const outcome = ref<ReaderEntryOutcome | null>(null)

  /** The newest entry operation owns the reactive outcome. */
  let activeRun = 0
  /** Whether the reader is showing a copy read from the device this entry. */
  let shownDeviceCopy = false

  /** Rethrow a real failure; a deliberate abort belongs to the new session. */
  function reportUnhandledError(error: unknown): void {
    if (!isCancellation(error)) throw error
  }

  function isLiveRun(session: ReaderRunContext, run: number): boolean {
    return run === activeRun && session.isCurrent()
  }

  function settle(
    session: ReaderRunContext,
    run: number,
    value: ReaderEntryOutcome,
  ): ReaderEntryOutcome {
    if (isLiveRun(session, run)) outcome.value = value
    return value
  }

  /** Whether the reader has content it can actually show. */
  function hasUsableContent(systemId: string): boolean {
    if (contentStore.hasLoadedContent()) return true
    if (systemStore.currentSystem?.id !== systemId) return false
    // An entered System whose Module metadata failed has nothing usable: an
    // empty `modules` list must not read as a successful entry.
    if (systemStore.modules.length === 0) return false
    return !contentStore.hasContentLoadFailures
  }

  /** Content-load or device-copy failures that make a full success dishonest. */
  function hasEntryFailures(): boolean {
    return contentStore.hasContentLoadFailures || contentStore.offlineSyncError !== null
  }

  /** Whether a device-copy refresh did not complete successfully. */
  function cacheRefreshFailed(cache: CacheSyncOutcome | null): boolean {
    return (
      cache === null ||
      cache === 'skipped' ||
      contentStore.offlineSyncError !== null ||
      contentStore.manifestLoadFailed
    )
  }

  function assessOutcome(
    systemId: string,
    shownCopy: boolean,
    refresh: RefreshState,
  ): ReaderEntryOutcome {
    if (!hasUsableContent(systemId)) {
      return systemStore.currentSystem?.id === systemId ? 'failed' : 'unavailable'
    }
    if (shownCopy && refresh !== 'ok') return 'saved-copy'
    return refresh === 'failed' || hasEntryFailures() ? 'partial' : 'complete'
  }

  /**
   * Outcome of a background refresh for content that was already readable. A
   * refresh that did not complete successfully never claims fresh success;
   * the readable copy or loaded content is reported as `saved-copy` instead.
   */
  function assessRefreshedCopy(systemId: string, refreshFailed: boolean): ReaderEntryOutcome {
    if (!hasUsableContent(systemId)) {
      return systemStore.currentSystem?.id === systemId ? 'failed' : 'unavailable'
    }
    if (refreshFailed) return 'saved-copy'
    return contentStore.hasContentLoadFailures ? 'partial' : 'complete'
  }

  function expandModules(modules: { id: string }[]): void {
    for (const module of modules) panelStore.expandedModuleIds.add(module.id)
  }

  async function fetchProofreadStatus(systemId: string): Promise<void> {
    if (!proofreadStore.canProofread) return
    await proofreadStore.fetchStatus(systemId)
  }

  /**
   * Where the shared "enter, open a reader session, load the manifest, restore
   * the source" sequence stopped.
   */
  type PrepareOutcome = 'ready' | 'read-only' | 'superseded'

  /**
   * Enter the System and open the reader session far enough to load content.
   * `read-only` means the reader may only use its device copy; `superseded`
   * means a newer entry run owns the session and this one must stop.
   */
  async function prepareReader(
    systemId: string,
    session: ReaderRunContext,
    run: number,
    options: { preserveLiveDraft?: boolean } = {},
  ): Promise<PrepareOutcome> {
    await systemStore.enterSystem(systemId)
    if (!isLiveRun(session, run)) return 'superseded'
    if (contentStore.readOnly) return 'read-only'

    contentStore.beginReaderSession()
    await contentStore.fetchManifest(systemId)
    if (!isLiveRun(session, run)) return 'superseded'
    if (contentStore.readOnly) return 'read-only'

    // A preserved Live/Draft session keeps its source; any other entry re-reads
    // the saved source choice before loading content.
    if (!options.preserveLiveDraft) contentStore.initializeSourceMode()
    return 'ready'
  }

  /** A device-copy refresh's cache outcome and whether it adopted fresh content. */
  interface AdoptedCopy {
    cache: CacheSyncOutcome | null
    refreshed: boolean
  }

  /**
   * Maintain the device copy and adopt only successfully written content.
   * Returns null when a newer entry run superseded this one mid-sequence.
   */
  async function syncAndAdopt(
    systemId: string,
    session: ReaderRunContext,
    run: number,
  ): Promise<AdoptedCopy | null> {
    const cache = await contentStore.syncOfflineCopy(systemId)
    if (!isLiveRun(session, run)) return null
    const refreshed = cache === 'pinned' || cache === 'up-to-date'
    if (refreshed) {
      await contentStore.reloadReleasedContent(systemId)
      if (!isLiveRun(session, run)) return null
    }
    await fetchProofreadStatus(systemId)
    if (!isLiveRun(session, run)) return null
    return { cache, refreshed }
  }

  /**
   * A signed-out or offline reader only uses the copy already on the device.
   * It never downloads or updates content.
   */
  async function enterDeviceLocal(
    systemId: string,
    session: ReaderRunContext,
    run: number,
    copyAvailable: boolean,
  ): Promise<ReaderEntryOutcome> {
    contentStore.clearOfflineSyncError()
    if (!copyAvailable) {
      await contentStore.fetchManifest(systemId)
      if (!isLiveRun(session, run)) return 'unavailable'
      session.ready()
    }
    return settle(session, run, hasUsableContent(systemId) ? 'saved-copy' : 'unavailable')
  }

  /** First online visit: there is no usable copy yet, so the reader waits. */
  async function firstVisit(
    systemId: string,
    session: ReaderRunContext,
    run: number,
  ): Promise<ReaderEntryOutcome> {
    const prepared = await prepareReader(systemId, session, run)
    if (prepared === 'superseded') return 'unavailable'
    if (prepared === 'read-only') {
      session.ready()
      return settle(session, run, hasUsableContent(systemId) ? 'saved-copy' : 'unavailable')
    }

    if (systemStore.currentSystem?.id !== systemId) {
      session.ready()
      return settle(session, run, 'unavailable')
    }

    const loaded = await contentStore.fetchMissingModules(systemId, contentStore.readableModules)
    if (!isLiveRun(session, run)) return 'unavailable'
    expandModules(loaded)
    session.ready()
    await fetchProofreadStatus(systemId)
    if (!isLiveRun(session, run)) return 'unavailable'

    const initial = settle(session, run, assessOutcome(systemId, false, 'pending'))
    // Maintain the device copy without blocking the first read.
    void contentStore
      .syncOfflineCopy(systemId)
      .then(() => {
        if (!isLiveRun(session, run)) return
        const refresh: RefreshState = contentStore.offlineSyncError === null ? 'ok' : 'failed'
        outcome.value = assessOutcome(systemId, false, refresh)
      })
      .catch(reportUnhandledError)
    return initial
  }

  /**
   * A device copy is already readable. Fetch server metadata and only adopt a
   * newer copy after it has been stored successfully, so a failure leaves the
   * open reader untouched.
   */
  async function refreshCopy(
    systemId: string,
    session: ReaderRunContext,
    run: number,
  ): Promise<void> {
    const prepared = await prepareReader(systemId, session, run)
    if (prepared === 'superseded') return
    if (prepared === 'read-only') {
      session.ready()
      return
    }

    if (systemStore.currentSystem?.id !== systemId) {
      outcome.value = assessRefreshedCopy(systemId, true)
      return
    }

    const adopted = await syncAndAdopt(systemId, session, run)
    if (!adopted) return
    outcome.value = assessRefreshedCopy(systemId, cacheRefreshFailed(adopted.cache))
  }

  /** Open a System from scratch inside its fresh reader session. */
  async function beginEntry(
    systemId: string,
    run: number,
    session: ReaderRunContext,
  ): Promise<ReaderEntryOutcome> {
    shownDeviceCopy = false
    outcome.value = null

    const previousId = systemStore.currentSystem?.id
    const sameSystem = previousId === systemId

    // Genuinely switching to a different System: unload the previous one so its
    // rule-browsing history does not leak into the new context. Merely passing
    // through HomeView and back to the same System must not clear it.
    if (!sameSystem && previousId) {
      historyStore.clearSystem(previousId)
      proofreadStore.clear()
      contentStore.clear()
    }

    // Local-first: a complete device copy is shown before any network work.
    // Keep an already-loaded same-System context (including a Live/Draft
    // session) instead of replacing it with the cached read-only projection.
    let copyAvailable = sameSystem && contentStore.hasLoadedContent()
    let loadedFromDevice = false
    if (!copyAvailable) {
      copyAvailable = await contentStore.loadDeviceCopy(systemId)
      if (!isLiveRun(session, run)) return 'unavailable'
      loadedFromDevice = copyAvailable
    }

    if (copyAvailable) {
      contentStore.beginReaderSession()
      expandModules(contentStore.activeModules)
      if (loadedFromDevice) {
        contentStore.markDeviceCopyStale()
        shownDeviceCopy = true
      }
      session.ready()
    }

    // A signed-out or offline reader never requests new content or versions.
    if (contentStore.readOnly) {
      return enterDeviceLocal(systemId, session, run, copyAvailable)
    }

    if (copyAvailable) {
      // The reader is already usable; check for and apply a newer copy in the
      // background without blocking the first read.
      const immediate = loadedFromDevice ? 'saved-copy' : 'complete'
      const settled = settle(session, run, immediate)
      void refreshCopy(systemId, session, run).catch(reportUnhandledError)
      return settled
    }

    return firstVisit(systemId, session, run)
  }

  /**
   * Explicit Retry from a failed content load or failed device-copy refresh.
   * Reuses the current reader session and loaded content: an open Live/Draft
   * editor and its unsaved input are preserved. Reconnect alone never retries.
   */
  async function retryEntry(
    systemId: string,
    run: number,
    session: ReaderRunContext,
  ): Promise<ReaderEntryOutcome> {
    // Keep the saved-copy/stale state while clearing the failure so a retry that
    // fails again reports it afresh.
    const wasStale = contentStore.deviceCopyStale
    contentStore.clearOfflineSyncError()
    if (wasStale) contentStore.markDeviceCopyStale()

    if (contentStore.readOnly) {
      await contentStore.fetchManifest(systemId)
      if (!isLiveRun(session, run)) return 'unavailable'
      const loaded = await contentStore.fetchMissingModules(systemId, contentStore.readableModules)
      if (!isLiveRun(session, run)) return 'unavailable'
      expandModules(loaded)
      session.ready()
      return settle(session, run, hasUsableContent(systemId) ? 'saved-copy' : 'unavailable')
    }

    try {
      // A preserved Live/Draft session keeps its source and unsaved input;
      // every other retry re-reads the saved source choice.
      const preserveLiveDraft = contentStore.liveSessionActive && contentStore.viewMode === 'draft'

      const prepared = await prepareReader(systemId, session, run, { preserveLiveDraft })
      if (prepared === 'superseded') return 'unavailable'
      if (prepared === 'read-only') {
        session.ready()
        return settle(session, run, hasUsableContent(systemId) ? 'saved-copy' : 'unavailable')
      }

      const loaded = await contentStore.fetchMissingModules(systemId, contentStore.readableModules)
      if (!isLiveRun(session, run)) return 'unavailable'
      expandModules(loaded)

      const adopted = await syncAndAdopt(systemId, session, run)
      if (!adopted) return 'unavailable'

      session.ready()
      return settle(
        session,
        run,
        assessOutcome(
          systemId,
          shownDeviceCopy,
          cacheRefreshFailed(adopted.cache) ? 'failed' : 'ok',
        ),
      )
    } catch (error) {
      if (!isLiveRun(session, run)) return 'unavailable'
      // A failed retry leaves cached content and the failure banner in place.
      session.ready()
      const failed = settle(session, run, assessOutcome(systemId, shownDeviceCopy, 'failed'))
      // A cancellation belongs to the session that replaced this one; a real
      // failure still reaches the caller after the failed outcome is settled.
      if (!isCancellation(error)) throw error
      return failed
    }
  }

  /**
   * Open (or retry) the reader for a System. Resolves once the reader is
   * readable; a device copy's server refresh keeps running in the background
   * and updates `outcome` when it lands.
   */
  async function enter(
    systemId: string,
    options: ReaderEntryOptions = {},
  ): Promise<ReaderEntryOutcome> {
    const run = ++activeRun
    const retry = options.retry === true
    // Opening a System starts a fresh session generation before any new work;
    // a retry keeps the current generation and its loaded reader.
    if (!retry) readerSession.open(systemId)

    const result = await readerSession.run(systemId, 'open', (session) =>
      retry ? retryEntry(systemId, run, session) : beginEntry(systemId, run, session),
    )
    return result ?? 'unavailable'
  }

  /** Forget the reported outcome; called when the reader view closes. */
  function reset(): void {
    outcome.value = null
    shownDeviceCopy = false
  }

  return {
    outcome,
    enter,
    reset,
  }
})
