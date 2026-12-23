import { defineStore } from 'pinia'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useSystemStore } from '@/stores/system'

export interface NonReaderEntryOptions {
  /**
   * Enter even when the System is already the current context, refreshing the
   * System and Module metadata (edit views). An active reader session is still
   * only cancelled when the current System differs.
   */
  reload?: boolean
  /**
   * Treat a current System with no loaded Modules as not entered, cancelling
   * the leftover reader session and re-entering (Module detail).
   */
  requireModules?: boolean
  /** Also load the account's memberships after entering. */
  memberships?: boolean
  /** Also load the account's subscriptions after entering. */
  subscriptions?: boolean
  /** Also load the System manifest after entering. */
  manifest?: boolean
}

/**
 * Entry for non-reader surfaces (System/Module detail and edit views). Owns
 * the order-sensitive sequence: cancel a conflicting reader session, enter the
 * System context, then load the requested metadata, memberships,
 * subscriptions, and manifest. The reader keeps its own single entry operation
 * in `readerEntry`.
 */
export const useNonReaderEntryStore = defineStore('nonReaderEntry', () => {
  const systemStore = useSystemStore()
  const membershipStore = useMembershipStore()
  const contentStore = useContentStore()

  /**
   * Load the current account's memberships and subscriptions in parallel.
   * Module detail uses this phase before deciding whether it needs the System
   * context.
   */
  async function loadEntitlements(): Promise<void> {
    await Promise.all([membershipStore.fetchMemberships(), membershipStore.fetchSubscriptions()])
  }

  /**
   * Enter the System when needed, cancelling a conflicting reader session
   * first, then load any requested metadata in parallel.
   */
  async function enter(systemId: string, options: NonReaderEntryOptions = {}): Promise<void> {
    const currentId = systemStore.currentSystem?.id
    const differentSystem = currentId !== systemId
    const missingModules = options.requireModules === true && systemStore.modules.length === 0
    const shouldEnter = differentSystem || missingModules || options.reload === true

    if (shouldEnter) {
      // These views live outside the reader; end any session left by the
      // previous System so its background entry cannot block this one.
      if (differentSystem || missingModules) systemStore.cancelSystemEntry()
      await systemStore.enterSystem(systemId)
    }

    const loads: Promise<void>[] = []
    if (options.memberships) loads.push(membershipStore.fetchMemberships())
    if (options.subscriptions) loads.push(membershipStore.fetchSubscriptions())
    if (options.manifest) loads.push(contentStore.fetchManifest(systemId))
    if (loads.length > 0) await Promise.all(loads)
  }

  return {
    enter,
    loadEntitlements,
  }
})
