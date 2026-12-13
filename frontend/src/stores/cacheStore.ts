import { ref, toRaw } from 'vue'
import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { isCancellation, request } from '@/lib/http'
import { idbDelete, idbGet, idbGetAll, idbGetAllKeys, idbPutMany } from '@/lib/idb'
import type { IdbWrite } from '@/lib/idb'
import type {
  System,
  Module,
  ManifestEntry,
  Rule,
  IndexEntry,
  GameDatum,
  ContentMode,
  ApiResource,
  ApiCollection,
} from '@/types/domain'

export type ContentKind = 'rules' | 'index' | 'game-data'

/**
 * Result of a pin attempt. Callers that only care about background refreshes
 * can ignore this; UI callers use it to avoid reporting a false success.
 */
export type PinOutcome = 'pinned' | 'skipped' | 'no-content' | 'request-failed'

/**
 * Result of a cache sync. Background callers can ignore it; UI callers use it
 * to avoid reporting a false success.
 */
export type CacheSyncOutcome = PinOutcome | 'up-to-date'

export interface CachedSystem {
  system: System
  modules: Module[]
}

/** Options for patching a saved content record after a successful mutation. */
export interface UpdateCachedSourceItemsOptions {
  /**
   * Only patch a Released record cached from this version. A record from another
   * release is left to the offline sync rather than mixing versions.
   */
  expectedVersionId?: string
}

interface CachedReleasedContent<T> {
  version_id: string
  items: T[]
}

/** A Draft copy has no release version; it is replaced on each successful refresh. */
interface CachedDraftContent<T> {
  items: T[]
  cachedAt: number
}

/**
 * One content source's saved copy, as read by the reader. Draft and Released
 * records stay separate in IndexedDB, but callers only name the source they
 * want. `versionId` is the Released snapshot the copy came from and is null for
 * Draft; `cachedAt` is when the Draft copy was written and is null for Released.
 */
export interface CachedSourceContent<T> {
  source: ContentMode
  items: T[]
  versionId: string | null
  cachedAt: number | null
}

/**
 * Result of a Draft cache refresh. A failure leaves every earlier Draft copy in
 * place; it never clears or rewrites Released content. `partial` means some
 * Modules were written while at least one failed.
 */
export type DraftCacheOutcome = 'pinned' | 'partial' | 'no-content' | 'request-failed'

export interface CachedSystemMeta {
  systemId: string
  name: string
  versionString: string
  cachedAt: number
  size: number
  /** Module id → cached released version id. Absent on caches from older builds. */
  cachedReleases?: Record<string, string>
  /** Module id → cached released revision. Absent on caches from older builds. */
  cachedRevisions?: Record<string, number | null>
  /**
   * Module ids with a cached Draft copy. A Draft-only System therefore has a
   * registry entry even though it has no released content. Absent on caches
   * from older builds; the Draft records themselves are still readable.
   */
  cachedDraftModules?: string[]
}

/**
 * A released Module the current account may fetch, with its manifest version
 * and revision. Version and revision are both needed because a Back-edit bumps
 * only the revision while keeping the version id.
 */
export interface CacheTarget {
  moduleId: string
  versionId: string
  revision?: number | null
}

const CONTENT_KINDS: ContentKind[] = ['rules', 'index', 'game-data']

function manifestKey(systemId: string, moduleId: string): string {
  return `${systemId}:${moduleId}`
}

function releasedContentKey(systemId: string, moduleId: string, kind: ContentKind): string {
  return `${systemId}:${moduleId}:${kind}`
}

function draftContentKey(systemId: string, moduleId: string, kind: ContentKind): string {
  return `${systemId}:${moduleId}:${kind}`
}

function draftEndpoint(moduleId: string, kind: ContentKind): string {
  const suffix = kind === 'index' ? 'index-entries' : kind
  return `/modules/${moduleId}/${suffix}`
}

function jsonSize(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length
}

function extractManifestEntries(
  payload:
    | { system_id?: string; name?: string; modules?: ManifestEntry[] }
    | ManifestEntry[]
    | null
    | undefined,
): ManifestEntry[] {
  if (Array.isArray(payload)) return payload
  return payload?.modules ?? []
}

type WriteRecord = IdbWrite

function moduleOrder(a: Module, b: Module): number {
  if (a.is_core !== b.is_core) return a.is_core ? -1 : 1
  return a.sort_order - b.sort_order
}

/**
 * Keep a Module readable in the device-local reader when its released content
 * is cached. Online permissions are fetched separately and are never widened by
 * this projection.
 */
function withDeviceReleaseRead(module: Module): Module {
  return {
    ...module,
    permissions: {
      ...module.permissions,
      'content.view_released': true,
    },
  }
}

export const useCacheStore = defineStore('cache', () => {
  const { get } = useApi()

  const cachedSystems = ref<CachedSystemMeta[]>([])
  const pinInProgress = ref<Set<string>>(new Set())
  const bytesUsed = ref(0)
  const quota = ref(0)

  function isCached(systemId: string): boolean {
    return cachedSystems.value.some((entry) => entry.systemId === systemId)
  }

  /**
   * Fetch a released JSON collection from an absolute URL using the
   * authenticated axios instance. Throws a descriptive Error on any failure so
   * a missing content kind aborts the pin rather than being silently skipped.
   */
  async function fetchCollection<T>(url: string, signal?: AbortSignal): Promise<T[]> {
    let json: T[]
    try {
      json = await request<T[]>({ method: 'GET', url, signal })
    } catch (error) {
      if (isCancellation(error)) throw error
      throw new Error(`Failed to download content from ${url}`)
    }
    if (!Array.isArray(json)) {
      throw new Error(`Content from ${url} was not a collection`)
    }
    return json
  }

  /**
   * Fetch one kind of a Module's Draft content. A failed or malformed response
   * aborts that Module's refresh so its earlier Draft copy is kept.
   */
  async function fetchDraftCollection<T>(
    systemId: string,
    moduleId: string,
    kind: ContentKind,
    signal?: AbortSignal,
  ): Promise<T[]> {
    const result = await get<ApiCollection<T>>(
      `/systems/${systemId}${draftEndpoint(moduleId, kind)}`,
      { signal },
    )
    if (!result.ok || !Array.isArray(result.data.data)) {
      throw new Error(`Failed to download Draft ${kind} for ${moduleId}`)
    }
    return result.data.data
  }

  async function loadRegistry(): Promise<void> {
    const entries = await idbGetAll<CachedSystemMeta>('meta')
    cachedSystems.value = entries
    bytesUsed.value = entries.reduce((sum, entry) => sum + entry.size, 0)
  }

  async function estimateStorage(): Promise<{ usage: number; quota: number }> {
    try {
      if (navigator.storage?.estimate) {
        const estimate = await navigator.storage.estimate()
        quota.value = estimate.quota ?? 0
        bytesUsed.value = estimate.usage ?? 0
        return { usage: bytesUsed.value, quota: quota.value }
      }
    } catch {
      // fall through to size-based accounting
    }

    await loadRegistry()
    return { usage: bytesUsed.value, quota: quota.value }
  }

  async function pinSystem(systemId: string, signal?: AbortSignal): Promise<PinOutcome> {
    if (pinInProgress.value.has(systemId)) return 'skipped'

    pinInProgress.value = new Set(pinInProgress.value).add(systemId)

    try {
      const [systemResult, modulesResult, manifestResult] = await Promise.all([
        get<ApiResource<System>>(`/systems/${systemId}`, { signal }),
        get<ApiCollection<Module>>(`/systems/${systemId}/modules`, { signal }),
        get<ApiResource<{ system_id: string; name?: string; modules?: ManifestEntry[] }>>(
          `/systems/${systemId}/manifest`,
          { signal },
        ),
      ])

      if (signal?.aborted) return 'request-failed'
      if (!systemResult.ok || !modulesResult.ok || !manifestResult.ok) return 'request-failed'

      const system = systemResult.data.data
      const modules = modulesResult.data.data
      const manifestEntries = extractManifestEntries(manifestResult.data.data)

      const manifestByModule = new Map<string, ManifestEntry>()
      for (const entry of manifestEntries) {
        manifestByModule.set(entry.module_id, entry)
      }

      const viewable = modules.filter((module) => {
        const entry = manifestByModule.get(module.id)
        return (
          (module.permissions?.['content.view_released'] ?? false) &&
          entry?.content != null &&
          entry.version_id != null
        )
      })

      if (viewable.length === 0) return 'no-content'

      // The device copy belongs to the device, not the account. Merge the
      // current account's Module metadata over whatever is already cached so a
      // later account with fewer permissions cannot hide previously cached
      // Modules. Only Modules this account can fetch are updated.
      const existing = await getCachedSystem(systemId)
      const modulesById = new Map<string, Module>()
      for (const module of existing?.modules ?? []) modulesById.set(module.id, module)
      for (const module of modules) modulesById.set(module.id, module)

      const viewableIds = new Set(viewable.map((module) => module.id))
      const releasedEntries = new Map<string, ManifestEntry>()
      const cachedReleases: Record<string, string> = {}
      const cachedRevisions: Record<string, number | null> = {}
      for (const moduleId of modulesById.keys()) {
        const current = manifestByModule.get(moduleId)
        const cached = await getCachedManifest(systemId, moduleId)
        const entry =
          viewableIds.has(moduleId) && current?.content != null && current.version_id != null
            ? current
            : cached
        if (entry?.content != null && entry.version_id != null) {
          releasedEntries.set(moduleId, entry)
          cachedReleases[moduleId] = entry.version_id
          cachedRevisions[moduleId] = entry.revision
        }
      }

      const mergedModules = [...modulesById.values()]
        .map((module) => (releasedEntries.has(module.id) ? withDeviceReleaseRead(module) : module))
        .sort(moduleOrder)

      let size = jsonSize(system) + jsonSize(mergedModules)
      const records: WriteRecord[] = [
        { store: 'systems', key: systemId, value: { system, modules: mergedModules } },
      ]

      for (const module of viewable) {
        const entry = manifestByModule.get(module.id)
        const content = entry?.content
        const versionId = entry?.version_id
        if (!entry || !content || versionId == null) continue
        size += jsonSize(entry)
        records.push({ store: 'manifests', key: manifestKey(systemId, module.id), value: entry })

        const [rules, index, gameData] = await Promise.all([
          fetchCollection<Rule>(content.rules, signal),
          fetchCollection<IndexEntry>(content.index, signal),
          fetchCollection<GameDatum>(content['game-data'], signal),
        ])

        const byKind: Record<ContentKind, unknown[]> = {
          rules,
          index,
          'game-data': gameData,
        }

        for (const kind of CONTENT_KINDS) {
          const items = byKind[kind]
          size += jsonSize(items)
          records.push({
            store: 'releasedContent',
            key: releasedContentKey(systemId, module.id, kind),
            value: { version_id: versionId, items },
          })
        }
      }

      // Keep any existing Draft copies registered when the Released copy is
      // refreshed. Older caches may predate `cachedDraftModules`.
      const previousMeta = await idbGet<CachedSystemMeta>('meta', systemId)
      const cachedDraftModules =
        previousMeta?.cachedDraftModules ?? (await draftModuleIdsFromStore(systemId))

      const meta: CachedSystemMeta = {
        systemId,
        name: system.name,
        versionString: [
          ...new Set(
            [...releasedEntries.values()]
              .map((entry) => entry.version_string)
              .filter((value): value is string => value != null),
          ),
        ].join(', '),
        cachedAt: Date.now(),
        size,
        cachedReleases,
        cachedRevisions,
        ...(cachedDraftModules.length > 0 ? { cachedDraftModules } : {}),
      }
      records.push({ store: 'meta', key: systemId, value: meta })

      if (signal?.aborted) return 'request-failed'
      await assertStorageHeadroom(size)
      if (signal?.aborted) return 'request-failed'
      await writeRecords(records)

      cachedSystems.value = [...cachedSystems.value.filter((e) => e.systemId !== systemId), meta]
      bytesUsed.value = cachedSystems.value.reduce((sum, e) => sum + e.size, 0)
      return 'pinned'
    } finally {
      pinInProgress.value = new Set([...pinInProgress.value].filter((id) => id !== systemId))
    }
  }

  /**
   * Refresh the device's Draft copies for the given Modules. Every requested
   * Module is fetched independently: a failed Module keeps its earlier Draft
   * copy, while successful Modules are written together in one transaction.
   * Released records are never touched, and Draft records never overwrite them.
   */
  async function syncDraftSystem(
    systemId: string,
    moduleIds: string[],
    signal?: AbortSignal,
  ): Promise<DraftCacheOutcome> {
    if (moduleIds.length === 0) return 'no-content'

    const records: WriteRecord[] = []
    let size = 0
    let failures = 0
    const cachedAt = Date.now()

    for (const moduleId of moduleIds) {
      if (signal?.aborted) break
      try {
        const [rules, index, gameData] = await Promise.all([
          fetchDraftCollection<Rule>(systemId, moduleId, 'rules', signal),
          fetchDraftCollection<IndexEntry>(systemId, moduleId, 'index', signal),
          fetchDraftCollection<GameDatum>(systemId, moduleId, 'game-data', signal),
        ])

        const byKind: Record<ContentKind, unknown[]> = {
          rules,
          index,
          'game-data': gameData,
        }

        for (const kind of CONTENT_KINDS) {
          const items = byKind[kind]
          size += jsonSize(items)
          records.push({
            store: 'draftContent',
            key: draftContentKey(systemId, moduleId, kind),
            value: { items, cachedAt },
          })
        }
      } catch {
        failures++
      }
    }

    if (signal?.aborted) return 'request-failed'
    if (records.length === 0) {
      return failures > 0 ? 'request-failed' : 'no-content'
    }

    await assertStorageHeadroom(size)
    if (signal?.aborted) return 'request-failed'
    await writeRecords(records)
    return failures > 0 ? 'partial' : 'pinned'
  }

  /**
   * Module ids that have any cached Draft record, derived from the Draft store
   * itself. Used for caches written before `cachedDraftModules` existed and to
   * keep the registry accurate after a partial refresh.
   */
  async function draftModuleIdsFromStore(systemId: string): Promise<string[]> {
    const prefix = `${systemId}:`
    const keys = await idbGetAllKeys('draftContent')
    const moduleIds = new Set<string>()
    for (const key of keys) {
      if (typeof key !== 'string' || !key.startsWith(prefix)) continue
      const moduleId = key.slice(prefix.length).split(':')[0]
      if (moduleId) moduleIds.add(moduleId)
    }
    return [...moduleIds]
  }

  /**
   * Record a Draft-only device copy in the registry and in the System metadata
   * store so it can be opened after a cold restart. A System that also has a
   * Released copy keeps that copy; this only merges the current Module metadata
   * and the Draft module ids, preserving any earlier device-only read rights.
   */
  async function recordDraftSystemCopy(
    systemId: string,
    system: System,
    modules: Module[],
    draftModuleIds: string[],
  ): Promise<void> {
    const [existingSystem, existingMeta, existingDraftModuleIds] = await Promise.all([
      getCachedSystem(systemId),
      idbGet<CachedSystemMeta>('meta', systemId),
      draftModuleIdsFromStore(systemId),
    ])

    // Callers pass Pinia/Vue reactive objects. IndexedDB structured-clones its
    // values, which rejects proxies, so persist the raw objects instead.
    const systemValue = toRaw(system)

    const modulesById = new Map<string, Module>()
    for (const module of existingSystem?.modules ?? []) modulesById.set(module.id, module)
    for (const module of modules) {
      const moduleValue = toRaw(module)
      const existing = modulesById.get(moduleValue.id)
      // A previously cached Released copy keeps its device read capability even
      // when this account's server metadata no longer grants it.
      modulesById.set(
        moduleValue.id,
        existing?.permissions?.['content.view_released']
          ? withDeviceReleaseRead(moduleValue)
          : moduleValue,
      )
    }
    const mergedModules = [...modulesById.values()].sort(moduleOrder)

    const cachedDraftModules = [...new Set([...existingDraftModuleIds, ...draftModuleIds])].sort()

    const meta: CachedSystemMeta = {
      systemId,
      name: systemValue.name,
      versionString: existingMeta?.versionString ?? '',
      cachedAt: Date.now(),
      size: existingMeta?.size ?? jsonSize(systemValue) + jsonSize(mergedModules),
      ...(existingMeta?.cachedReleases ? { cachedReleases: existingMeta.cachedReleases } : {}),
      ...(existingMeta?.cachedRevisions ? { cachedRevisions: existingMeta.cachedRevisions } : {}),
      ...(cachedDraftModules.length > 0 ? { cachedDraftModules } : {}),
    }

    await writeRecords([
      { store: 'systems', key: systemId, value: { system: systemValue, modules: mergedModules } },
      { store: 'meta', key: systemId, value: meta },
    ])

    cachedSystems.value = [...cachedSystems.value.filter((e) => e.systemId !== systemId), meta]
    bytesUsed.value = cachedSystems.value.reduce((sum, e) => sum + e.size, 0)
  }

  /**
   * Check a device copy's stored manifests for completeness. This also covers
   * a cache written before `cachedReleases`/`cachedRevisions` existed: its
   * manifest records are still sufficient to decide completeness.
   */
  async function deviceCopyIsComplete(systemId: string, targets: CacheTarget[]): Promise<boolean> {
    const cached = await getCachedSystem(systemId)
    if (!cached) return false

    for (const target of targets) {
      const module = cached.modules.find((entry) => entry.id === target.moduleId)
      if (!module || !(module.permissions?.['content.view_released'] ?? false)) return false
      const manifest = await getCachedManifest(systemId, target.moduleId)
      if (manifest?.content == null || manifest.version_id !== target.versionId) return false
      if (target.revision != null && manifest.revision !== target.revision) return false
    }

    return true
  }

  /** Whether the registry entry already records every target at its exact release. */
  async function metaIsCurrent(
    systemId: string,
    meta: CachedSystemMeta,
    targets: CacheTarget[],
  ): Promise<boolean> {
    if (!meta.cachedReleases) return deviceCopyIsComplete(systemId, targets)

    for (const target of targets) {
      if (meta.cachedReleases[target.moduleId] !== target.versionId) return false
      if (target.revision == null) continue

      const cachedRevision = meta.cachedRevisions?.[target.moduleId]
      if (cachedRevision !== undefined) {
        if (cachedRevision !== target.revision) return false
        continue
      }

      // Older metadata recorded the version but not the revision. Fall back to
      // the cached manifest, which has carried the revision all along.
      const manifest = await getCachedManifest(systemId, target.moduleId)
      if (manifest?.revision !== target.revision) return false
    }

    return true
  }

  /**
   * Bring the device copy up to date automatically. Uncached systems are
   * pinned; cached systems are re-pinned only when a released Module this
   * account can read is missing from the device copy, has a different version,
   * or is at a different revision (a Back-edit). Other systems are never
   * touched.
   */
  async function syncSystem(
    systemId: string,
    targets: CacheTarget[],
    signal?: AbortSignal,
  ): Promise<CacheSyncOutcome> {
    const meta = cachedSystems.value.find((entry) => entry.systemId === systemId)

    if (signal?.aborted) return 'request-failed'
    if (targets.length === 0) return meta ? 'up-to-date' : 'no-content'

    if (meta && (await metaIsCurrent(systemId, meta, targets))) return 'up-to-date'

    return pinSystem(systemId, signal)
  }

  async function assertStorageHeadroom(pendingSize: number): Promise<void> {
    const { usage, quota } = await estimateStorage()
    if (quota > 0 && usage + pendingSize > quota) {
      throw new Error('Not enough storage space to cache this system offline.')
    }
  }

  async function writeRecords(records: WriteRecord[]): Promise<void> {
    try {
      await idbPutMany(records)
    } catch {
      throw new Error('Failed to save the offline cache. Please try again.')
    }
  }

  async function unpinSystem(systemId: string): Promise<void> {
    const prefix = `${systemId}:`
    const [manifestKeys, releasedContentKeys, draftContentKeys] = await Promise.all([
      idbGetAllKeys('manifests'),
      idbGetAllKeys('releasedContent'),
      idbGetAllKeys('draftContent'),
    ])

    const manifests = manifestKeys.filter(
      (key) => typeof key === 'string' && key.startsWith(prefix),
    )
    const releasedContents = releasedContentKeys.filter(
      (key) => typeof key === 'string' && key.startsWith(prefix),
    )
    const draftContents = draftContentKeys.filter(
      (key) => typeof key === 'string' && key.startsWith(prefix),
    )

    await Promise.all([
      idbDelete('systems', systemId),
      idbDelete('meta', systemId),
      ...manifests.map((key) => idbDelete('manifests', key)),
      ...releasedContents.map((key) => idbDelete('releasedContent', key)),
      ...draftContents.map((key) => idbDelete('draftContent', key)),
    ])

    cachedSystems.value = cachedSystems.value.filter((e) => e.systemId !== systemId)
    bytesUsed.value = cachedSystems.value.reduce((sum, e) => sum + e.size, 0)
  }

  function getCachedSystem(systemId: string): Promise<CachedSystem | undefined> {
    return idbGet<CachedSystem>('systems', systemId)
  }

  function getCachedSystemMeta(systemId: string): Promise<CachedSystemMeta | undefined> {
    return idbGet<CachedSystemMeta>('meta', systemId)
  }

  function getCachedManifest(
    systemId: string,
    moduleId: string,
  ): Promise<ManifestEntry | undefined> {
    return idbGet<ManifestEntry>('manifests', manifestKey(systemId, moduleId))
  }

  /**
   * Read one saved content source for a Module. Draft and Released copies remain
   * distinct records; callers name only the source they want to read.
   */
  async function getCachedSourceContent<T>(
    systemId: string,
    moduleId: string,
    source: ContentMode,
    kind: ContentKind,
  ): Promise<CachedSourceContent<T> | undefined> {
    if (source === 'draft') {
      const draft = await idbGet<CachedDraftContent<T>>(
        'draftContent',
        draftContentKey(systemId, moduleId, kind),
      )
      if (!draft) return undefined
      return { source, items: draft.items, versionId: null, cachedAt: draft.cachedAt }
    }

    const released = await idbGet<CachedReleasedContent<T>>(
      'releasedContent',
      releasedContentKey(systemId, moduleId, kind),
    )
    if (!released) return undefined
    return { source, items: released.items, versionId: released.version_id, cachedAt: null }
  }

  /**
   * Patch one saved content record in place after a successful mutation, so a
   * source switch reads the change without a network refresh. The record is
   * never deleted: an absent record stays absent (the device has no copy of
   * that source to correct) and a Released record from another version is left
   * to the offline sync. `mutate` receives the stored items and returns the new
   * array; only the items move, the record envelope stays intact.
   */
  async function updateCachedSourceItems<T>(
    systemId: string,
    moduleId: string,
    source: ContentMode,
    kind: ContentKind,
    mutate: (items: T[]) => T[],
    options: UpdateCachedSourceItemsOptions = {},
  ): Promise<void> {
    if (source === 'draft') {
      const key = draftContentKey(systemId, moduleId, kind)
      const draft = await idbGet<CachedDraftContent<T>>('draftContent', key)
      if (!draft) return
      await idbPutMany([
        {
          store: 'draftContent',
          key,
          value: { items: toRaw(mutate(draft.items)), cachedAt: draft.cachedAt },
        },
      ])
      return
    }

    const key = releasedContentKey(systemId, moduleId, kind)
    const released = await idbGet<CachedReleasedContent<T>>('releasedContent', key)
    if (!released) return
    if (
      options.expectedVersionId !== undefined &&
      released.version_id !== options.expectedVersionId
    ) {
      return
    }
    await idbPutMany([
      {
        store: 'releasedContent',
        key,
        value: { version_id: released.version_id, items: toRaw(mutate(released.items)) },
      },
    ])
  }

  return {
    cachedSystems,
    pinInProgress,
    bytesUsed,
    quota,
    isCached,
    loadRegistry,
    estimateStorage,
    pinSystem,
    unpinSystem,
    syncSystem,
    syncDraftSystem,
    recordDraftSystemCopy,
    getCachedSystem,
    getCachedSystemMeta,
    getCachedManifest,
    getCachedSourceContent,
    updateCachedSourceItems,
  }
})
