import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { useOnline } from '@/composables/useOnline'
import { useMembershipStore } from '@/stores/membership'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useCacheStore, type CachedSystem } from '@/stores/cacheStore'
import { deviceReadModule, deviceReadSystem } from '@/lib/deviceCopy'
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

  // ── Per-system maps (persistent across home/system views) ───────────────────
  const modulesBySystem = ref<Record<string, Module[]>>({})

  // ── Current system context ───────────────────────────────────────────────────
  const currentSystem = ref<System | null>(null)

  // Modules whose metadata and released-read permission come from the device
  // copy rather than the current server response. Their content stays readable,
  // but they must never be treated as fetchable or editable for this account.
  const deviceOnlyModuleIds = ref<Set<string>>(new Set())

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
  function moduleOrder(a: Module, b: Module): number {
    if (a.is_core !== b.is_core) return a.is_core ? -1 : 1
    return a.sort_order - b.sort_order
  }

  /** Whether a Module's readable metadata comes only from this device's copy. */
  function isDeviceOnlyModule(moduleId: string): boolean {
    return deviceOnlyModuleIds.value.has(moduleId)
  }

  /**
   * Read the device copy without letting an unavailable IndexedDB break an
   * online session. Tests and privacy-restricted environments may have no
   * IndexedDB at all; that simply means there is no device copy here.
   */
  async function readCachedSystem(systemId: string): Promise<CachedSystem | undefined> {
    try {
      return await useCacheStore().getCachedSystem(systemId)
    } catch {
      return undefined
    }
  }

  /**
   * Load a System and its Modules from the device copy as a read-only
   * projection. Every cached Module becomes device-only, so stale cached
   * permissions cannot authorize new fetches or server-backed changes. The read
   * runs in its own background session run; a superseded read changes nothing.
   */
  async function hydrateCachedSystem(systemId: string): Promise<boolean> {
    const hydrated = await useReaderSessionStore().run(systemId, 'background', async (session) => {
      const cached = await readCachedSystem(systemId)
      if (!session.isCurrent() || !cached) return false

      currentSystem.value = deviceReadSystem(cached.system)
      modulesBySystem.value[systemId] = cached.modules.map(deviceReadModule).sort(moduleOrder)
      deviceOnlyModuleIds.value = new Set(cached.modules.map((module) => module.id))
      return true
    })
    return hydrated ?? false
  }

  /**
   * Merge the current server response with the device copy. A Module the
   * server no longer returns, or now denies released reading for, keeps its
   * cached released-read capability and content but is marked device-only.
   */
  function mergeServerModules(
    systemId: string,
    serverModules: Module[],
    cached: CachedSystem | undefined,
  ): void {
    const cachedById = new Map((cached?.modules ?? []).map((module) => [module.id, module]))
    const serverIds = new Set(serverModules.map((module) => module.id))
    const deviceOnly = new Set<string>()
    const merged: Module[] = []

    for (const module of serverModules) {
      const cachedModule = cachedById.get(module.id)
      const hasCachedRelease = cachedModule?.permissions?.['content.view_released'] ?? false
      if (!module.permissions?.['content.view_released'] && hasCachedRelease) {
        merged.push({
          ...module,
          permissions: { ...module.permissions, 'content.view_released': true },
        })
        deviceOnly.add(module.id)
      } else {
        merged.push(module)
      }
    }

    for (const cachedModule of cached?.modules ?? []) {
      if (serverIds.has(cachedModule.id)) continue
      merged.push(deviceReadModule(cachedModule))
      deviceOnly.add(cachedModule.id)
    }

    modulesBySystem.value[systemId] = merged.sort(moduleOrder)
    deviceOnlyModuleIds.value = deviceOnly
  }

  /**
   * Enter a System for reading. Online it reads the device copy, merges the
   * server's System and Modules over it, and marks denied/absent Modules as
   * device-only; offline it hydrates the read-only device projection. The entry
   * runs in its own background session run.
   */
  async function enterSystem(systemId: string): Promise<void> {
    await useReaderSessionStore().run(systemId, 'background', async (session) => {
      if (useOnline().offline.value) {
        await hydrateCachedSystem(systemId)
        return
      }

      const cached = await readCachedSystem(systemId)
      if (!session.isCurrent()) return

      const [systemResult, modulesResult] = await Promise.all([
        get<ApiResource<System>>(`/systems/${systemId}`, { signal: session.signal }),
        get<ApiCollection<Module>>(`/systems/${systemId}/modules`, { signal: session.signal }),
      ])
      if (!session.isCurrent()) return

      if (systemResult.ok) {
        currentSystem.value = systemResult.data.data
      } else if (cached) {
        currentSystem.value = deviceReadSystem(cached.system)
      }

      if (modulesResult.ok) {
        mergeServerModules(systemId, modulesResult.data.data, cached)
      } else if (cached) {
        modulesBySystem.value[systemId] = cached.modules.map(deviceReadModule).sort(moduleOrder)
        deviceOnlyModuleIds.value = new Set(cached.modules.map((module) => module.id))
      }
    })
  }

  function exitSystem(): void {
    useReaderSessionStore().end()
    currentSystem.value = null
  }

  // ── Permission capability reads ──────────────────────────────────────────────
  // One read per action, from the API permission map the surface already holds.
  function canManageSystem(system: System | null | undefined): boolean {
    return system?.permissions?.['system.manage'] ?? false
  }

  function canCreateModule(system: System | null | undefined): boolean {
    return system?.permissions?.['module.create'] ?? false
  }

  function canDeleteModule(module: Module | null | undefined): boolean {
    return module?.permissions?.['module.delete'] ?? false
  }

  function canPublishVersion(module: Module | null | undefined): boolean {
    return module?.permissions?.['version.publish'] ?? false
  }

  function canPublishVersionFor(systemId: string, moduleId: string): boolean {
    const module = modulesBySystem.value[systemId]?.find((entry) => entry.id === moduleId)
    return canPublishVersion(module)
  }

  /**
   * Invalidate an in-flight System entry without clearing the loaded System,
   * Modules, reader context, or device cache. Used when the reader view closes.
   */
  function cancelSystemEntry(): void {
    useReaderSessionStore().end()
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
    modulesBySystem,
    currentSystem,
    deviceOnlyModuleIds,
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
    hydrateCachedSystem,
    isDeviceOnlyModule,
    exitSystem,
    cancelSystemEntry,
    // permission capability reads
    canManageSystem,
    canCreateModule,
    canDeleteModule,
    canPublishVersion,
    canPublishVersionFor,
    // modules
    fetchModules,
    createModule,
    updateModule,
    deleteModule,
    createVersion,
  }
})
