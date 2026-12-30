import { ref, toRaw } from 'vue'
import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { isCancellation, request } from '@/lib/http'
import { idbDelete, idbGet, idbGetAllKeys, idbPutMany } from '@/lib/idb'
import type { IdbWrite } from '@/lib/idb'
import { CONTENT_KINDS, draftCollectionUrl } from '@/lib/contentKinds'
import type { ContentKind } from '@/lib/contentKinds'
import type {
  System,
  Module,
  ManifestEntry,
  ContentMode,
  ApiResource,
  ApiCollection,
} from '@/types/domain'

export type { ContentKind }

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
  /** Module id → cached released version id. */
  cachedReleases: Record<string, string>
  /** Module id → cached released revision. */
  cachedRevisions: Record<string, number | null>
  /**
   * Module ids with a cached Draft copy. A Draft-only System therefore has a
   * registry entry even though it has no released content.
   */
  cachedDraftModules: string[]
}

/** Options for a released-content sync. */
export interface SyncSystemOptions {
  /** Called with the Modules whose content was written on a successful sync. */
  onChangedModuleIds?: (moduleIds: string[]) => void
}

interface ReleasedSyncResult {
  outcome: CacheSyncOutcome
  changedModuleIds: string[]
  hadCachedCopy: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCompleteSystemMeta(value: unknown): value is CachedSystemMeta {
  if (!isRecord(value)) return false
  return (
    typeof value.systemId === 'string' &&
    typeof value.name === 'string' &&
    typeof value.versionString === 'string' &&
    typeof value.cachedAt === 'number' &&
    typeof value.size === 'number' &&
    isRecord(value.cachedReleases) &&
    Object.values(value.cachedReleases).every((versionId) => typeof versionId === 'string') &&
    isRecord(value.cachedRevisions) &&
    Object.values(value.cachedRevisions).every(
      (revision) => revision === null || typeof revision === 'number',
    ) &&
    Array.isArray(value.cachedDraftModules) &&
    value.cachedDraftModules.every((moduleId) => typeof moduleId === 'string')
  )
}

/**
 * Collect Rules, Index entries, and Game data for one Module through one
 * per-kind path. Callers supply the source-specific fetch and record rules.
 */
async function collectContentKinds(
  fetchKind: (kind: ContentKind) => Promise<unknown[]>,
  recordKind: (kind: ContentKind, items: unknown[]) => void,
): Promise<void> {
  const collected = await Promise.all(
    CONTENT_KINDS.map(async (kind) => ({ kind, items: await fetchKind(kind) })),
  )
  for (const { kind, items } of collected) {
    recordKind(kind, items)
  }
}

function manifestKey(systemId: string, moduleId: string): string {
  return `${systemId}:${moduleId}`
}

function releasedContentKey(systemId: string, moduleId: string, kind: ContentKind): string {
  return `${systemId}:${moduleId}:${kind}`
}

function draftContentKey(systemId: string, moduleId: string, kind: ContentKind): string {
  return `${systemId}:${moduleId}:${kind}`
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
  async function fetchCollection(url: string, signal?: AbortSignal): Promise<unknown[]> {
    let json: unknown[]
    try {
      json = await request<unknown[]>({ method: 'GET', url, signal })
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
  async function fetchDraftCollection(
    systemId: string,
    moduleId: string,
    kind: ContentKind,
    signal?: AbortSignal,
  ): Promise<unknown[]> {
    const result = await get<ApiCollection<unknown>>(draftCollectionUrl(systemId, moduleId, kind), {
      signal,
    })
    if (!result.ok || !Array.isArray(result.data.data)) {
      throw new Error(`Failed to download Draft ${kind} for ${moduleId}`)
    }
    return result.data.data
  }

  async function loadRegistry(): Promise<void> {
    const keys = await idbGetAllKeys('meta')
    const entries: CachedSystemMeta[] = []
    for (const key of keys) {
      if (typeof key !== 'string') continue
      const entry = await getCachedSystemMeta(key)
      if (entry) entries.push(entry)
    }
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

  /**
   * Fetch System/Modules/Manifest metadata and synchronize only the Released
   * Modules whose device copy is missing, at another version, at another
   * revision, or missing a required cached record. Unchanged Modules keep their
   * stored manifests/content records; device-only Modules and Draft records are
   * preserved. All writes happen in one transaction so a failure leaves the
   * prior copy intact.
   */
  async function syncReleasedSystem(
    systemId: string,
    signal?: AbortSignal,
  ): Promise<ReleasedSyncResult> {
    if (pinInProgress.value.has(systemId)) {
      return { outcome: 'skipped', changedModuleIds: [], hadCachedCopy: false }
    }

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

      if (signal?.aborted) {
        return { outcome: 'request-failed', changedModuleIds: [], hadCachedCopy: false }
      }
      if (!systemResult.ok || !modulesResult.ok || !manifestResult.ok) {
        return { outcome: 'request-failed', changedModuleIds: [], hadCachedCopy: false }
      }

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

      // The device copy belongs to the device, not the account. Merge the
      // current account's Module metadata over whatever is already cached so a
      // later account with fewer permissions cannot hide previously cached
      // Modules. Only Modules this account can fetch are updated.
      const cachedCopy = await readCachedCopyWithMeta(systemId)
      const hadCachedCopy = cachedCopy !== undefined
      if (viewable.length === 0 && !hadCachedCopy) {
        return { outcome: 'no-content', changedModuleIds: [], hadCachedCopy }
      }

      const existing = cachedCopy?.system
      const existingMeta = cachedCopy?.meta
      const modulesById = new Map<string, Module>()
      for (const module of existing?.modules ?? []) modulesById.set(module.id, module)
      for (const module of modules) modulesById.set(module.id, module)

      const viewableIds = new Set(viewable.map((module) => module.id))

      const storedManifests = new Map<string, ManifestEntry | undefined>()
      await Promise.all(
        [...modulesById.keys()].map(async (moduleId) => {
          storedManifests.set(
            moduleId,
            await idbGet<ManifestEntry>('manifests', manifestKey(systemId, moduleId)),
          )
        }),
      )
      if (signal?.aborted) {
        return { outcome: 'request-failed', changedModuleIds: [], hadCachedCopy }
      }

      async function readStoredContent(
        moduleId: string,
      ): Promise<Partial<Record<ContentKind, CachedReleasedContent<unknown>>>> {
        const records: Partial<Record<ContentKind, CachedReleasedContent<unknown>>> = {}
        await Promise.all(
          CONTENT_KINDS.map(async (kind) => {
            records[kind] = await idbGet<CachedReleasedContent<unknown>>(
              'releasedContent',
              releasedContentKey(systemId, moduleId, kind),
            )
          }),
        )
        return records
      }

      const releasedEntries = new Map<string, ManifestEntry>()
      const cachedReleases: Record<string, string> = {}
      const cachedRevisions: Record<string, number | null> = {}
      const rewriteTargets: Array<{ module: Module; entry: ManifestEntry }> = []
      let preservedSize = 0

      for (const moduleId of modulesById.keys()) {
        if (viewableIds.has(moduleId)) {
          const current = manifestByModule.get(moduleId)
          if (!current?.content || current.version_id == null) continue
          const stored = storedManifests.get(moduleId)
          const records = await readStoredContent(moduleId)
          const metadataCurrent =
            existingMeta !== undefined &&
            existingMeta.cachedReleases[moduleId] === current.version_id &&
            existingMeta.cachedRevisions[moduleId] === current.revision
          const manifestCurrent =
            stored != null &&
            stored.content != null &&
            stored.version_id === current.version_id &&
            stored.revision === current.revision
          const contentCurrent = CONTENT_KINDS.every((kind) => {
            const record = records[kind]
            return (
              record != null &&
              Array.isArray(record.items) &&
              record.version_id === current.version_id
            )
          })
          if (!metadataCurrent || !manifestCurrent || !contentCurrent) {
            rewriteTargets.push({ module: modulesById.get(moduleId)!, entry: current })
          } else {
            preservedSize += jsonSize(current)
            for (const kind of CONTENT_KINDS) {
              preservedSize += jsonSize(records[kind]!.items)
            }
          }
          releasedEntries.set(moduleId, current)
          cachedReleases[moduleId] = current.version_id
          cachedRevisions[moduleId] = current.revision
        } else {
          const stored = storedManifests.get(moduleId)
          if (stored?.content != null && stored.version_id != null) {
            const records = await readStoredContent(moduleId)
            releasedEntries.set(moduleId, stored)
            cachedReleases[moduleId] = stored.version_id
            cachedRevisions[moduleId] = stored.revision
            preservedSize += jsonSize(stored)
            for (const kind of CONTENT_KINDS) {
              const record = records[kind]
              if (record) preservedSize += jsonSize(record.items)
            }
          }
        }
      }

      const mergedModules = [...modulesById.values()]
        .map((module) => (releasedEntries.has(module.id) ? withDeviceReleaseRead(module) : module))
        .sort(moduleOrder)

      let size = jsonSize(system) + jsonSize(mergedModules) + preservedSize
      const records: WriteRecord[] = [
        { store: 'systems', key: systemId, value: { system, modules: mergedModules } },
      ]

      for (const { module, entry } of rewriteTargets) {
        const content = entry.content
        const versionId = entry.version_id
        if (!content || versionId == null) continue
        size += jsonSize(entry)
        records.push({ store: 'manifests', key: manifestKey(systemId, module.id), value: entry })

        await collectContentKinds(
          (kind) => fetchCollection(content[kind], signal),
          (kind, items) => {
            size += jsonSize(items)
            records.push({
              store: 'releasedContent',
              key: releasedContentKey(systemId, module.id, kind),
              value: { version_id: versionId, items },
            })
          },
        )
      }

      // Keep any existing Draft copies registered when the Released copy is
      // refreshed.
      const cachedDraftModules = cachedCopy?.meta.cachedDraftModules ?? []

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
        cachedDraftModules,
      }
      records.push({ store: 'meta', key: systemId, value: meta })

      if (signal?.aborted) {
        return { outcome: 'request-failed', changedModuleIds: [], hadCachedCopy }
      }
      await assertStorageHeadroom(size)
      if (signal?.aborted) {
        return { outcome: 'request-failed', changedModuleIds: [], hadCachedCopy }
      }
      await writeRecords(records)

      cachedSystems.value = [...cachedSystems.value.filter((e) => e.systemId !== systemId), meta]
      bytesUsed.value = cachedSystems.value.reduce((sum, e) => sum + e.size, 0)
      return {
        outcome:
          viewable.length === 0
            ? 'no-content'
            : rewriteTargets.length > 0
              ? 'pinned'
              : 'up-to-date',
        changedModuleIds: rewriteTargets.map((target) => target.module.id),
        hadCachedCopy,
      }
    } finally {
      pinInProgress.value = new Set([...pinInProgress.value].filter((id) => id !== systemId))
    }
  }

  async function pinSystem(systemId: string, signal?: AbortSignal): Promise<PinOutcome> {
    const result = await syncReleasedSystem(systemId, signal)
    if (result.outcome === 'up-to-date') return 'pinned'
    return result.outcome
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
        await collectContentKinds(
          (kind) => fetchDraftCollection(systemId, moduleId, kind, signal),
          (kind, items) => {
            size += jsonSize(items)
            records.push({
              store: 'draftContent',
              key: draftContentKey(systemId, moduleId, kind),
              value: { items, cachedAt },
            })
          },
        )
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
    const cachedCopy = await readCachedCopyWithMeta(systemId)
    const existingSystem = cachedCopy?.system
    const existingMeta = cachedCopy?.meta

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

    const cachedDraftModules = [
      ...new Set([...(existingMeta?.cachedDraftModules ?? []), ...draftModuleIds]),
    ].sort()

    const meta: CachedSystemMeta = {
      systemId,
      name: systemValue.name,
      versionString: existingMeta?.versionString ?? '',
      cachedAt: Date.now(),
      size: existingMeta?.size ?? jsonSize(systemValue) + jsonSize(mergedModules),
      cachedReleases: existingMeta?.cachedReleases ?? {},
      cachedRevisions: existingMeta?.cachedRevisions ?? {},
      cachedDraftModules,
    }

    await writeRecords([
      { store: 'systems', key: systemId, value: { system: systemValue, modules: mergedModules } },
      { store: 'meta', key: systemId, value: meta },
    ])

    cachedSystems.value = [...cachedSystems.value.filter((e) => e.systemId !== systemId), meta]
    bytesUsed.value = cachedSystems.value.reduce((sum, e) => sum + e.size, 0)
  }

  /**
   * Bring the device copy up to date automatically. Always fetches
   * System/Modules/Manifest metadata so new releases and Back-edit revisions
   * are detected, then writes content only for Modules whose device copy is
   * missing or changed. Returns `'up-to-date'` when no content needed writing.
   */
  async function syncSystem(
    systemId: string,
    signal?: AbortSignal,
    options: SyncSystemOptions = {},
  ): Promise<CacheSyncOutcome> {
    if (signal?.aborted) return 'request-failed'

    const result = await syncReleasedSystem(systemId, signal)
    if (result.outcome === 'up-to-date' || result.outcome === 'pinned') {
      options.onChangedModuleIds?.(result.changedModuleIds)
      return result.outcome
    }
    if (result.outcome === 'no-content' && result.hadCachedCopy) {
      options.onChangedModuleIds?.([])
      return 'up-to-date'
    }
    return result.outcome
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

  async function deleteStoredCopy(systemId: string): Promise<void> {
    const prefix = `${systemId}:`
    const [manifestKeys, releasedContentKeys, draftContentKeys] = await Promise.all([
      idbGetAllKeys('manifests'),
      idbGetAllKeys('releasedContent'),
      idbGetAllKeys('draftContent'),
    ])
    const keysForSystem = (keys: IDBValidKey[]): string[] =>
      keys.filter((key): key is string => typeof key === 'string' && key.startsWith(prefix))

    await Promise.all([
      idbDelete('systems', systemId),
      idbDelete('meta', systemId),
      ...keysForSystem(manifestKeys).map((key) => idbDelete('manifests', key)),
      ...keysForSystem(releasedContentKeys).map((key) => idbDelete('releasedContent', key)),
      ...keysForSystem(draftContentKeys).map((key) => idbDelete('draftContent', key)),
    ])
  }

  async function unpinSystem(systemId: string): Promise<void> {
    await deleteStoredCopy(systemId)
    cachedSystems.value = cachedSystems.value.filter((e) => e.systemId !== systemId)
    bytesUsed.value = cachedSystems.value.reduce((sum, e) => sum + e.size, 0)
  }

  async function getCachedSystemMeta(systemId: string): Promise<CachedSystemMeta | undefined> {
    const entry = await idbGet<unknown>('meta', systemId)
    if (entry === undefined) return undefined
    if (!isCompleteSystemMeta(entry)) {
      await deleteStoredCopy(systemId)
      return undefined
    }
    return entry
  }

  /**
   * Read a System and its validated metadata together. An incomplete metadata
   * record discards the device copy instead of admitting it.
   */
  async function readCachedCopyWithMeta(
    systemId: string,
  ): Promise<{ meta: CachedSystemMeta; system: CachedSystem | undefined } | undefined> {
    const meta = await getCachedSystemMeta(systemId)
    if (!meta) return undefined
    const system = await idbGet<CachedSystem>('systems', systemId)
    return { meta, system }
  }

  async function getCachedSystem(systemId: string): Promise<CachedSystem | undefined> {
    return (await readCachedCopyWithMeta(systemId))?.system
  }

  async function getCachedManifest(
    systemId: string,
    moduleId: string,
  ): Promise<ManifestEntry | undefined> {
    if (!(await getCachedSystemMeta(systemId))) return undefined
    return idbGet<ManifestEntry>('manifests', manifestKey(systemId, moduleId))
  }

  /**
   * Read one saved content source for a Module. Draft and Released copies remain
   * distinct records; callers name only the source they want to read. Direct
   * reads validate the copy's metadata first so an incomplete copy is discarded
   * instead of served.
   */
  async function getCachedSourceContent<T>(
    systemId: string,
    moduleId: string,
    source: ContentMode,
    kind: ContentKind,
  ): Promise<CachedSourceContent<T> | undefined> {
    if (!(await getCachedSystemMeta(systemId))) return undefined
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
