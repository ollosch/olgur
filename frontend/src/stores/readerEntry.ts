import { defineStore } from 'pinia'
import { isCancellation } from '@/lib/http'
import { useContentStore } from '@/stores/content'
import { useHistoryStore } from '@/stores/history'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useProofreadStore } from '@/stores/proofread'
import { useReaderSessionStore } from '@/stores/readerSession'
import type { ReaderRunContext } from '@/stores/readerSession'
import { useSystemStore } from '@/stores/system'

export interface ReaderEntryOptions {
  /**
   * Retry the current entry from its failed state. Reuses the open session and
   * the loaded reader, so a Draft editor and its unsaved input survive.
   */
  retry?: boolean
}

/**
 * Opening a System: local-first content, an optional background refresh that
 * adopts only successfully written content, and the proofreading status. This
 * is the one operation the reader view awaits for mount, direct System changes,
 * and both explicit Retry actions.
 *
 * The entry reports nothing. The view derives its banners from the content and
 * System state the entry leaves behind, so the operation's only result is the
 * loaded reader itself.
 */
export const useReaderEntryStore = defineStore('readerEntry', () => {
  const contentStore = useContentStore()
  const systemStore = useSystemStore()
  const historyStore = useHistoryStore()
  const proofreadStore = useProofreadStore()
  const panelStore = useLeftPanelStore()
  const readerSession = useReaderSessionStore()

  /** The newest entry operation owns the reader session. */
  let activeRun = 0

  /** Rethrow a real failure; a deliberate abort belongs to the new session. */
  function reportUnhandledError(error: unknown): void {
    if (!isCancellation(error)) throw error
  }

  function isDraftRun(session: ReaderRunContext, run: number): boolean {
    return run === activeRun && session.isCurrent()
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
    options: { preserveDraft?: boolean } = {},
  ): Promise<PrepareOutcome> {
    await systemStore.enterSystem(systemId)
    if (!isDraftRun(session, run)) return 'superseded'
    if (contentStore.readOnly) return 'read-only'

    contentStore.beginReaderSession()
    await contentStore.fetchManifest(systemId)
    if (!isDraftRun(session, run)) return 'superseded'
    if (contentStore.readOnly) return 'read-only'

    // A preserved Draft session keeps its source; any other entry re-reads
    // the saved source choice before loading content.
    if (!options.preserveDraft) contentStore.initializeSourceMode()
    return 'ready'
  }

  /**
   * Maintain the device copy and adopt only successfully written content.
   * Returns false when a newer entry run superseded this one mid-sequence.
   */
  async function syncAndAdopt(
    systemId: string,
    session: ReaderRunContext,
    run: number,
  ): Promise<boolean> {
    const cache = await contentStore.syncOfflineCopy(systemId)
    if (!isDraftRun(session, run)) return false
    if (cache === 'pinned' || cache === 'up-to-date') {
      await contentStore.reloadReleasedContent(systemId)
      if (!isDraftRun(session, run)) return false
    }
    await fetchProofreadStatus(systemId)
    if (!isDraftRun(session, run)) return false
    return true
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
  ): Promise<void> {
    contentStore.clearOfflineSyncError()
    if (!copyAvailable) {
      await contentStore.fetchManifest(systemId)
      if (!isDraftRun(session, run)) return
      session.ready()
    }
  }

  /** First online visit: there is no usable copy yet, so the reader waits. */
  async function firstVisit(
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
      session.ready()
      return
    }

    const loaded = await contentStore.fetchMissingModules(systemId, contentStore.readableModules)
    if (!isDraftRun(session, run)) return
    expandModules(loaded)
    session.ready()
    await fetchProofreadStatus(systemId)
    if (!isDraftRun(session, run)) return

    // Maintain the device copy without blocking the first read.
    void contentStore.syncOfflineCopy(systemId).catch(reportUnhandledError)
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

    if (systemStore.currentSystem?.id !== systemId) return

    await syncAndAdopt(systemId, session, run)
  }

  /** Open a System from scratch inside its fresh reader session. */
  async function beginEntry(
    systemId: string,
    run: number,
    session: ReaderRunContext,
  ): Promise<void> {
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
    // Keep an already-loaded same-System context (including a Draft
    // session) instead of replacing it with the cached read-only projection.
    let copyAvailable = sameSystem && contentStore.hasLoadedContent()
    let loadedFromDevice = false
    if (!copyAvailable) {
      copyAvailable = await contentStore.loadDeviceCopy(systemId)
      if (!isDraftRun(session, run)) return
      loadedFromDevice = copyAvailable
    }

    if (copyAvailable) {
      contentStore.beginReaderSession()
      expandModules(contentStore.activeModules)
      if (loadedFromDevice) contentStore.markDeviceCopyStale()
      session.ready()
    }

    // A signed-out or offline reader never requests new content or versions.
    if (contentStore.readOnly) {
      return enterDeviceLocal(systemId, session, run, copyAvailable)
    }

    if (copyAvailable) {
      // The reader is already usable; check for and apply a newer copy in the
      // background without blocking the first read.
      void refreshCopy(systemId, session, run).catch(reportUnhandledError)
      return
    }

    return firstVisit(systemId, session, run)
  }

  /**
   * Explicit Retry from a failed content load or failed device-copy refresh.
   * Reuses the current reader session and loaded content: an open Draft
   * editor and its unsaved input are preserved. Reconnect alone never retries.
   */
  async function retryEntry(
    systemId: string,
    run: number,
    session: ReaderRunContext,
  ): Promise<void> {
    // Keep the saved-copy/stale state while clearing the failure so a retry that
    // fails again reports it afresh.
    const wasStale = contentStore.deviceCopyStale
    contentStore.clearOfflineSyncError()
    if (wasStale) contentStore.markDeviceCopyStale()

    if (contentStore.readOnly) {
      await contentStore.fetchManifest(systemId)
      if (!isDraftRun(session, run)) return
      const loaded = await contentStore.fetchMissingModules(systemId, contentStore.readableModules)
      if (!isDraftRun(session, run)) return
      expandModules(loaded)
      session.ready()
      return
    }

    try {
      // A preserved Draft session keeps its source and unsaved input;
      // every other retry re-reads the saved source choice.
      const preserveDraft =
        contentStore.draftSessionActive && contentStore.effectiveViewMode === 'draft'

      const prepared = await prepareReader(systemId, session, run, { preserveDraft })
      if (prepared === 'superseded') return
      if (prepared === 'read-only') {
        session.ready()
        return
      }

      const loaded = await contentStore.fetchMissingModules(systemId, contentStore.readableModules)
      if (!isDraftRun(session, run)) return
      expandModules(loaded)

      const adopted = await syncAndAdopt(systemId, session, run)
      if (!adopted) return

      session.ready()
    } catch (error) {
      if (!isDraftRun(session, run)) return
      // A failed retry leaves cached content and the failure banner in place.
      session.ready()
      // A cancellation belongs to the session that replaced this one; a real
      // failure still reaches the caller.
      if (!isCancellation(error)) throw error
    }
  }

  /**
   * Open (or retry) the reader for a System. Resolves once the reader is
   * readable; a device copy's server refresh keeps running in the background.
   */
  async function enter(
    systemId: string,
    options: ReaderEntryOptions = {},
  ): Promise<void> {
    const run = ++activeRun
    const retry = options.retry === true
    // Opening a System starts a fresh session generation before any new work;
    // a retry keeps the current generation and its loaded reader.
    if (!retry) readerSession.open(systemId)

    await readerSession.run(systemId, 'open', (session) =>
      retry ? retryEntry(systemId, run, session) : beginEntry(systemId, run, session),
    )
  }

  return {
    enter,
  }
})
