import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { useOnline } from '@/composables/useOnline'
import { useMembershipStore } from '@/stores/membership'
import { useCacheStore } from '@/stores/cacheStore'
import type { ApiResult } from '@/lib/http'
import type {
  System,
  DiscoverableSystem,
  PresentationSystem,
  Module,
  CreateSystemRequest,
  CreateModuleRequest,
  CreateVersionPayload,
  UpdateModuleRequest,
  UpdateSystemRequest,
  ApiResource,
  ApiCollection,
} from '@/types/domain'

export const useSystemStore = defineStore('system', () => {
  const { get, post, put, del, loading } = useApi()

  // ── Systems list (home/browse view) ─────────────────────────────────────────
  const systems = ref<System[]>([])

  // ── Discoverable systems (systems whose core has a released version) ────────
  const discoverableSystems = ref<DiscoverableSystem[]>([])

  // ── Redacted presentation views, keyed by system id ────────────────────────
  const presentations = ref<Record<string, PresentationSystem | null>>({})

  // ── Per-system maps (persistent across home/system views) ───────────────────
  const modulesBySystem = ref<Record<string, Module[]>>({})

  // ── Current system context ───────────────────────────────────────────────────
  const currentSystem = ref<System | null>(null)

  // ── Computed shortcuts for system view ──────────────────────────────────────
  const modules = computed((): Module[] =>
    currentSystem.value ? (modulesBySystem.value[currentSystem.value.id] ?? []) : [],
  )

  // ── Systems list actions ─────────────────────────────────────────────────────
  async function fetchSystems(): Promise<void> {
    const result = await get<ApiCollection<System>>('/systems')
    if (result.ok) {
      systems.value = result.data.data
    }
  }

  async function fetchDiscoverableSystems(): Promise<void> {
    const result = await get<ApiCollection<DiscoverableSystem>>('/systems/discoverable')
    if (result.ok) {
      discoverableSystems.value = result.data.data
    }
  }

  async function fetchPresentation(systemId: string): Promise<ApiResult<PresentationSystem>> {
    const result = await get<ApiResource<PresentationSystem>>(`/systems/${systemId}/presentation`)
    if (!result.ok) return result
    presentations.value[systemId] = result.data.data
    return { ok: true, data: result.data.data }
  }

  async function createSystem(data: CreateSystemRequest): Promise<ApiResult<System>> {
    const result = await post<ApiResource<System>, CreateSystemRequest>('/systems', data)
    if (result.ok) {
      systems.value.push(result.data.data)
      const membershipStore = useMembershipStore()
      await Promise.all([membershipStore.fetchMemberships(), membershipStore.fetchSubscriptions()])
      return { ok: true, data: result.data.data }
    }
    return result
  }

  async function deleteSystem(id: string): Promise<ApiResult<void>> {
    const result = await del<void>(`/systems/${id}`)
    if (result.ok) {
      systems.value = systems.value.filter((s) => s.id !== id)
    }
    return result
  }

  async function updateSystem(
    systemId: string,
    data: UpdateSystemRequest,
  ): Promise<ApiResult<System>> {
    const system = currentSystem.value ?? systems.value.find((s) => s.id === systemId)
    // The backend treats config as a whole-object write, so send the complete
    // config merged over the stored one to avoid resetting omitted keys.
    const payload = {
      slug: system?.slug ?? '',
      name: data.name,
      description: data.description,
      config: { ...system?.config, ...data.config },
    }
    const result = await put<ApiResource<System>, typeof payload>(`/systems/${systemId}`, payload)
    if (result.ok) {
      currentSystem.value = result.data.data
      const idx = systems.value.findIndex((s) => s.id === systemId)
      if (idx !== -1) systems.value[idx] = result.data.data
      return { ok: true, data: result.data.data }
    }
    return result
  }

  async function updateModule(
    systemId: string,
    moduleId: string,
    data: UpdateModuleRequest,
  ): Promise<ApiResult<Module>> {
    const result = await put<ApiResource<Module>, UpdateModuleRequest>(
      `/systems/${systemId}/modules/${moduleId}`,
      data,
    )
    if (result.ok) {
      const existing = modulesBySystem.value[systemId] ?? []
      modulesBySystem.value[systemId] = existing.map((m) =>
        m.id === moduleId ? result.data.data : m,
      )
      return { ok: true, data: result.data.data }
    }
    return result
  }

  // ── Bootstrap ────────────────────────────────────────────────────────────────
  const initialized = ref(false)

  /**
   * Forget account-derived bootstrap state so the next sign-in fetches fresh
   * memberships and subscriptions instead of reusing the previous account's.
   * Device-local cached content is untouched.
   */
  function resetAccountState(): void {
    initialized.value = false
    useMembershipStore().resetAccount()
  }

  async function init(force = false): Promise<void> {
    if (initialized.value && !force) return

    const membershipStore = useMembershipStore()

    await Promise.all([
      fetchSystems(),
      fetchDiscoverableSystems(),
      membershipStore.fetchMemberships(),
      membershipStore.fetchSubscriptions(),
    ])

    initialized.value = true
  }

  // ── System entry / exit ──────────────────────────────────────────────────────
  async function enterSystem(systemId: string, localOnly = false): Promise<void> {
    if (localOnly || useOnline().offline.value) {
      const cached = await useCacheStore().getCachedSystem(systemId)
      if (cached) {
        currentSystem.value = cached.system
        modulesBySystem.value[systemId] = cached.modules
      }
      return
    }

    const [systemResult, modulesResult] = await Promise.all([
      get<ApiResource<System>>(`/systems/${systemId}`),
      get<ApiCollection<Module>>(`/systems/${systemId}/modules`),
    ])

    if (systemResult.ok) {
      currentSystem.value = systemResult.data.data
    }

    if (modulesResult.ok) {
      modulesBySystem.value[systemId] = modulesResult.data.data
    }
  }

  function exitSystem(): void {
    currentSystem.value = null
  }

  // ── Module actions ───────────────────────────────────────────────────────────
  async function fetchModules(systemId: string): Promise<void> {
    const result = await get<ApiCollection<Module>>(`/systems/${systemId}/modules`)
    if (result.ok) {
      modulesBySystem.value[systemId] = result.data.data
    }
  }

  async function createModule(
    systemId: string,
    data: CreateModuleRequest,
  ): Promise<ApiResult<Module>> {
    const result = await post<ApiResource<Module>, CreateModuleRequest>(
      `/systems/${systemId}/modules`,
      data,
    )
    if (result.ok) {
      const existing = modulesBySystem.value[systemId] ?? []
      modulesBySystem.value[systemId] = [...existing, result.data.data]
      await useMembershipStore().fetchSubscriptions()
      return { ok: true, data: result.data.data }
    }
    return result
  }

  async function deleteModule(systemId: string, moduleId: string): Promise<ApiResult<void>> {
    const result = await del<void>(`/systems/${systemId}/modules/${moduleId}`)
    if (result.ok) {
      const existing = modulesBySystem.value[systemId] ?? []
      modulesBySystem.value[systemId] = existing.filter((m) => m.id !== moduleId)
    }
    return result
  }

  async function createVersion(
    systemId: string,
    moduleId: string,
    payload: CreateVersionPayload,
  ): Promise<ApiResult<void>> {
    const result = await post<void>(`/systems/${systemId}/modules/${moduleId}/versions`, payload)
    if (result.ok) {
      const { useContentStore } = await import('@/stores/content')
      await useContentStore().fetchManifest(systemId)
    }
    return result
  }

  return {
    // state
    systems,
    discoverableSystems,
    presentations,
    modulesBySystem,
    currentSystem,
    // computed
    modules,
    // api state
    loading,
    // systems
    fetchSystems,
    fetchDiscoverableSystems,
    fetchPresentation,
    createSystem,
    deleteSystem,
    updateSystem,
    // bootstrap
    init,
    initialized,
    resetAccountState,
    // system context
    enterSystem,
    exitSystem,
    // modules
    fetchModules,
    createModule,
    updateModule,
    deleteModule,
    createVersion,
  }
})
