import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { useSystemStore } from '@/stores/system'
import { useReaderContextStore } from '@/stores/readerContext'
import type { ApiResult } from '@/lib/http'
import type {
  AdminMembership,
  Membership,
  QuickslotBindings,
  Subscription,
  UserSubscription,
  ApiCollection,
  ApiResource,
} from '@/types/domain'

export const useMembershipStore = defineStore('membership', () => {
  const { get, post, patch, del, loading } = useApi()
  const systemStore = useSystemStore()
  const readerContextStore = useReaderContextStore()

  // ── Per-system maps ──────────────────────────────────────────────────────────
  const membershipsBySystem = ref<Record<string, Membership | null>>({})

  // ── Flat subscription map (all user subscriptions, keyed by moduleId) ────────
  const subscriptions = ref<Record<string, UserSubscription | null>>({})

  // ── Computed shortcuts for current system ─────────────────────────────────────
  const membership = computed((): Membership | null =>
    systemStore.currentSystem
      ? (membershipsBySystem.value[systemStore.currentSystem.id] ?? null)
      : null,
  )

  /** Per-System number-row quickslot bindings from the current membership. */
  const quickslots = computed((): QuickslotBindings => membership.value?.config?.quickslots ?? {})

  // ── Computed shortcuts for home view ──────────────────────────────────────────
  const sortedSystems = computed(() =>
    [...systemStore.systems].sort((a, b) => {
      const aMember = !!membershipsBySystem.value[a.id]
      const bMember = !!membershipsBySystem.value[b.id]
      if (aMember && !bMember) return -1
      if (!aMember && bMember) return 1
      return 0
    }),
  )

  const memberSystems = computed(() =>
    sortedSystems.value.filter((s) => !!membershipsBySystem.value[s.id]),
  )

  const otherSystems = computed(() =>
    systemStore.discoverableSystems
      .filter((s) => !membershipsBySystem.value[s.id])
      .sort((a, b) => a.name.localeCompare(b.name)),
  )

  // ── Membership / subscription fetchers ────────────────────────────────────────
  // Guards against a response from a previous account landing after the account
  // changed (logout, session switch). Reset bumps the epoch and clears state.
  let accountEpoch = 0

  function resetAccount(): void {
    accountEpoch++
    membershipsBySystem.value = {}
    subscriptions.value = {}
    readerContextStore.endSession()
  }

  async function fetchMemberships(): Promise<void> {
    const epoch = accountEpoch
    const result = await get<ApiCollection<Membership>>('/me/memberships')
    if (epoch !== accountEpoch) return
    if (result.ok) {
      const map: Record<string, Membership | null> = {}
      for (const m of result.data.data) {
        map[m.system_id] = m
      }
      membershipsBySystem.value = map
    }
  }

  async function fetchSubscriptions(): Promise<void> {
    const epoch = accountEpoch
    const result = await get<ApiCollection<Subscription>>('/me/subscriptions')
    if (epoch !== accountEpoch) return
    if (result.ok) {
      const map: Record<string, UserSubscription | null> = {}
      for (const s of result.data.data) {
        map[s.module_id] = { id: s.id, editor: s.editor }
      }
      subscriptions.value = map
    }
  }

  async function refreshMembership(systemId: string): Promise<void> {
    const epoch = accountEpoch
    const result = await get<ApiCollection<Membership>>('/me/memberships')
    if (epoch !== accountEpoch) return
    if (result.ok) {
      const found = result.data.data.find((m) => m.system_id === systemId) ?? null
      membershipsBySystem.value[systemId] = found
    }
  }

  // ── Membership actions ─────────────────────────────────────────────────────────
  /**
   * Self-service join (stubbed payment). The backend refuses this unless
   * stubbed payments are enabled. Joining is idempotent and always
   * auto-subscribes the new member to the core module.
   */
  async function joinSystem(systemId: string): Promise<ApiResult<AdminMembership>> {
    const result = await post<ApiResource<AdminMembership>>(`/systems/${systemId}/memberships`)
    if (!result.ok) return result

    await Promise.all([fetchMemberships(), fetchSubscriptions(), systemStore.fetchSystems()])
    return { ok: true, data: result.data.data }
  }

  // ── Subscription actions ───────────────────────────────────────────────────────
  /**
   * Self-service subscribe (stubbed payment). The backend refuses this unless
   * stubbed payments are enabled. It is idempotent and auto-subscribes core.
   */
  async function subscribeToModule(
    systemId: string,
    moduleId: string,
  ): Promise<ApiResult<Subscription>> {
    const result = await post<ApiResource<Subscription>>(
      `/systems/${systemId}/modules/${moduleId}/subscriptions`,
    )
    if (!result.ok) return result

    await Promise.all([fetchMemberships(), fetchSubscriptions()])
    return { ok: true, data: result.data.data }
  }

  /**
   * Self-service unsubscribe (stubbed payment). The backend prunes the
   * membership's selected module when it was the one removed.
   */
  async function unsubscribeFromModule(
    systemId: string,
    moduleId: string,
  ): Promise<ApiResult<void>> {
    const result = await del<void>(`/systems/${systemId}/modules/${moduleId}/subscriptions`)
    if (!result.ok) return result

    await Promise.all([fetchMemberships(), fetchSubscriptions()])
    return { ok: true, data: undefined }
  }

  async function updateMembership(
    systemId: string,
    config: Record<string, unknown>,
  ): Promise<ApiResult<void>> {
    const epoch = accountEpoch
    const result = await patch<ApiResource<Membership>, { config: Record<string, unknown> }>(
      `/me/memberships/${systemId}`,
      { config },
    )
    if (epoch !== accountEpoch) return { ok: false, errors: {} }
    if (result.ok) {
      membershipsBySystem.value[systemId] = result.data.data
      return { ok: true, data: undefined }
    }
    return result
  }

  function setMembership(systemId: string, newMembership: Membership): void {
    membershipsBySystem.value[systemId] = newMembership
  }

  /**
   * Persist the single module currently being played for this system. `null`
   * clears the selection (browsing is Core-only). An explicit selection also
   * updates the device reader context, including the active session.
   */
  async function selectModule(systemId: string, moduleId: string | null): Promise<ApiResult<void>> {
    const result = await updateMembership(systemId, { selected_module_id: moduleId })
    if (result.ok) readerContextStore.setSelectedModuleId(systemId, moduleId)
    return result
  }

  /** Persist the System's number-row quickslot bindings in membership config. */
  async function updateQuickslots(
    systemId: string,
    bindings: QuickslotBindings,
  ): Promise<ApiResult<void>> {
    return updateMembership(systemId, { quickslots: bindings })
  }

  return {
    // state
    membershipsBySystem,
    subscriptions,
    // api state
    loading,
    // computed
    membership,
    quickslots,
    sortedSystems,
    memberSystems,
    otherSystems,
    // actions
    fetchMemberships,
    fetchSubscriptions,
    refreshMembership,
    joinSystem,
    subscribeToModule,
    unsubscribeFromModule,
    updateMembership,
    setMembership,
    selectModule,
    updateQuickslots,
    resetAccount,
  }
})
