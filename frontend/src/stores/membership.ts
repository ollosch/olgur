import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { useSystemStore } from '@/stores/system'
import { useReaderContextStore } from '@/stores/readerContext'
import type { ApiResult } from '@/lib/http'
import type {
  Membership,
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
  /**
   * Mirror the reader-relevant parts of a membership onto the device so the
   * signed-out or offline reader keeps the same browsing context and bookmarks.
   */
  function rememberReaderContext(membership: Membership): void {
    readerContextStore.remember(membership.system_id, {
      selectedModuleId: membership.config?.selected_module_id ?? null,
      bookmarks: membership.config?.bookmarks ?? [],
    })
  }

  async function fetchMemberships(): Promise<void> {
    const result = await get<ApiCollection<Membership>>('/me/memberships')
    if (result.ok) {
      const map: Record<string, Membership | null> = {}
      for (const m of result.data.data) {
        map[m.system_id] = m
        rememberReaderContext(m)
      }
      membershipsBySystem.value = map
    }
  }

  async function fetchSubscriptions(): Promise<void> {
    const result = await get<ApiCollection<Subscription>>('/me/subscriptions')
    if (result.ok) {
      const map: Record<string, UserSubscription | null> = {}
      for (const s of result.data.data) {
        map[s.module_id] = { id: s.id, editor: s.editor }
      }
      subscriptions.value = map
    }
  }

  async function refreshMembership(systemId: string): Promise<void> {
    const result = await get<ApiCollection<Membership>>('/me/memberships')
    if (result.ok) {
      const found = result.data.data.find((m) => m.system_id === systemId) ?? null
      membershipsBySystem.value[systemId] = found
      if (found) rememberReaderContext(found)
    }
  }

  // ── Membership actions ─────────────────────────────────────────────────────────
  /**
   * Self-service join (stubbed payment). The backend refuses this unless
   * stubbed payments are enabled. Joining is idempotent and always
   * auto-subscribes the new member to the core module.
   */
  async function joinSystem(systemId: string): Promise<ApiResult<Membership>> {
    const result = await post<ApiResource<Membership>, { config: Record<string, unknown> }>(
      `/systems/${systemId}/memberships`,
      { config: {} },
    )
    if (!result.ok) return result

    membershipsBySystem.value[systemId] = result.data.data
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
    const result = await patch<ApiResource<Membership>, { config: Record<string, unknown> }>(
      `/me/memberships/${systemId}`,
      { config },
    )
    if (result.ok) {
      membershipsBySystem.value[systemId] = result.data.data
      rememberReaderContext(result.data.data)
      return { ok: true, data: undefined }
    }
    return result
  }

  function setMembership(systemId: string, newMembership: Membership): void {
    membershipsBySystem.value[systemId] = newMembership
    rememberReaderContext(newMembership)
  }

  /**
   * Persist the single module currently being played for this system. `null`
   * clears the selection (browsing is Core-only).
   */
  async function selectModule(systemId: string, moduleId: string | null): Promise<ApiResult<void>> {
    return updateMembership(systemId, { selected_module_id: moduleId })
  }

  return {
    // state
    membershipsBySystem,
    subscriptions,
    // api state
    loading,
    // computed
    membership,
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
  }
})
