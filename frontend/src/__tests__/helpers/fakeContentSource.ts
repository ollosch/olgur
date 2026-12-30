import { ref } from 'vue'
import { vi, type Mock } from 'vitest'
import { createMemoryHistory, createRouter, type RouteRecordRaw, type Router } from 'vue-router'
import { CONTENT_KINDS } from '@/lib/contentKinds'
import type { ContentKind } from '@/lib/contentKinds'
import type {
  CacheSyncOutcome,
  DraftCacheOutcome,
  SyncSystemOptions,
} from '@/stores/cacheStore'
import type {
  ContentMode,
  GameDatum,
  IndexEntry,
  ManifestContent,
  ManifestEntry,
  Membership,
  MembershipConfig,
  Module,
  ModulePermissions,
  Rule,
  System,
  SystemConfig,
  User,
} from '@/types/domain'

/**
 * One fake content source behind the reader's two read roles:
 *
 * - the server side of `useApi().get` (Draft endpoints + manifest) and
 *   `request` (Released manifest URLs);
 * - the device side of `cacheStore.getCachedSourceContent`.
 *
 * Both roles read the same seeded in-memory state, so a spec drives the
 * content store through its public fetch interface and observes outputs,
 * failures, and which source answered — it never writes a content map to
 * establish "content is loaded".
 *
 * The singleton `contentSource` is safe to import from a `vi.mock` factory:
 * this module deliberately has no import of the stores it replaces.
 */

export interface ApiGetCall {
  url: string
  config?: { signal?: AbortSignal }
}

export type ApiMethod = 'get' | 'post' | 'put' | 'patch' | 'del'

export interface ApiWriteCall {
  method: Exclude<ApiMethod, 'get'>
  url: string
  body: unknown
  config?: { signal?: AbortSignal }
}

export interface RequestCall {
  method?: string
  url?: string
  signal?: AbortSignal
}

export interface SavedCopyCall {
  systemId: string
  moduleId: string
  source: ContentMode
  kind: ContentKind
}

export interface SavedCopy {
  source: ContentMode
  versionId: string | null
  items: unknown[]
}

export interface DeferredDraftRead {
  kind: ContentKind
  moduleId: string
  resolve(): void
}

export interface DeferredDraftReads {
  pending: DeferredDraftRead[]
  resolve(index: number): void
}

export interface DeferredSavedRead {
  source: ContentMode
  kind: ContentKind
  moduleId: string
  resolve(): void
}

export interface DeferredSavedReads {
  pending: DeferredSavedRead[]
  resolve(index: number): void
}

export interface DeferredGet {
  url: string
  resolve(response?: unknown): void
  readonly promise: Promise<unknown>
}

export interface DeferredGets {
  pending: DeferredGet[]
  resolve(index: number, response?: unknown): void
}

export interface SyncCall {
  systemId: string
  signal?: AbortSignal
}

export interface DraftSyncCall {
  systemId: string
  moduleIds: string[]
  signal?: AbortSignal
}

export interface SeedModuleOptions {
  id?: string
  slug?: string
  name?: string
  permissions?: Partial<ModulePermissions>
  isCore?: boolean
  sortOrder?: number
  deviceOnly?: boolean
}

export interface SeedSystemOptions {
  id?: string
  slug?: string
  permissions?: Partial<System['permissions']>
  modules?: SeedModuleOptions[]
  config?: Partial<SystemConfig> | null
}

export interface SeedCachedSystemOptions {
  system?: System
  modules?: SeedModuleOptions[]
  /** Seed a cached manifest for every Module. */
  manifest?: boolean
}

export interface SeedCopyOptions {
  systemId?: string
  moduleId?: string
  source: ContentMode
  kind: ContentKind
  items: unknown[]
  versionId?: string | null
}

export interface SeedKindOptions {
  systemId?: string
  moduleId?: string
  kind: ContentKind
  items: unknown[]
}

export interface SeedManifestOptions {
  systemId?: string
  moduleId: string
  versionId?: string | null
  versionString?: string | null
  revision?: number
  content?: ManifestContent | null

}

export interface SeedReleasedContentOptions {
  systemId?: string
  moduleId?: string
  versionId?: string | null
  revision?: number
  rules?: unknown[]
  index?: unknown[]
  gameData?: unknown[]
}

export interface SeedDraftContentOptions {
  systemId?: string
  moduleId?: string
  rules?: unknown[]
  index?: unknown[]
  gameData?: unknown[]
}

const DEFAULT_SYSTEM_ID = 'sys1'
const DEFAULT_MODULE_ID = 'mod1'
const RELEASED_CDN = 'https://cdn.example.com'

const draftUrlPattern = /^\/systems\/([^/]+)\/modules\/([^/]+)\/(rules|index-entries|game-data)$/
const releasedUrlPattern = /^https:\/\/cdn\.example\.com\/([^/]+)\/(rules|index|game-data)\.json$/

function kindFromDraftSuffix(suffix: string): ContentKind {
  return suffix === 'index-entries' ? 'index' : (suffix as ContentKind)
}

function copyKey(
  systemId: string,
  moduleId: string,
  source: ContentMode,
  kind: ContentKind,
): string {
  return `${systemId}:${moduleId}:${source}:${kind}`
}

function kindFailureKey(moduleId: string, kind: ContentKind | '*'): string {
  return `${moduleId}:${kind}`
}

/** The manifest URLs the fake serves content from, matching `makeManifestEntry`. */
export function makeManifestContent(moduleId = DEFAULT_MODULE_ID): ManifestContent {
  return {
    rules: `${RELEASED_CDN}/${moduleId}/rules.json`,
    index: `${RELEASED_CDN}/${moduleId}/index.json`,
    'game-data': `${RELEASED_CDN}/${moduleId}/game-data.json`,
  }
}

// ─── Shared fixtures ──────────────────────────────────────────────────────────

export function makePermissions(overrides: Partial<ModulePermissions> = {}): ModulePermissions {
  return {
    'module.update': false,
    'module.delete': false,
    'content.view_draft': false,
    'content.view_released': false,
    'content.edit': false,
    'content.proofread': false,
    'version.publish': false,
    'version.amend_latest': false,
    'subscription.manage': false,
    ...overrides,
  }
}

export type SystemFixtureOverrides = Partial<Omit<System, 'permissions'>> & {
  permissions?: Partial<System['permissions']>
}

export function makeSystem(id = DEFAULT_SYSTEM_ID, overrides: SystemFixtureOverrides = {}): System {
  const { permissions: overridePermissions, ...rest } = overrides
  return {
    id,
    slug: id,
    name: `System ${id}`,
    description: null,
    config: {
      global_rule_numbers: true,
      toc_depth: 3,
      proofread_threshold: 3,
      cover_image: null,
      collapse_examples: false,
      show_images: true,
    },
    permissions: {
      'system.manage': false,
      'membership.manage': false,
      'module.create': false,
      ...overridePermissions,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...rest,
  }
}

export interface ModuleFixtureOptions {
  id?: string
  slug?: string
  name?: string
  systemId?: string
  isCore?: boolean
  sortOrder?: number
  permissions?: Partial<ModulePermissions>
}

export type ModuleFixtureOverrides = Partial<Omit<Module, 'permissions'>> & {
  permissions?: Partial<ModulePermissions>
}

export function makeModule(
  options: ModuleFixtureOptions = {},
  overrides: ModuleFixtureOverrides = {},
): Module {
  const id = options.id ?? DEFAULT_MODULE_ID
  const { permissions: overridePermissions, ...rest } = overrides
  return {
    id,
    system_id: options.systemId ?? DEFAULT_SYSTEM_ID,
    slug: options.slug ?? id,
    name: options.name ?? `Module ${id}`,
    description: null,
    config: null,
    is_core: options.isCore ?? true,
    sort_order: options.sortOrder ?? 0,
    draft_revision: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...rest,
    permissions: makePermissions({ ...options.permissions, ...overridePermissions }),
  }
}

export function makeRule(id: string, overrides: Partial<Rule> = {}): Rule {
  return {
    id,
    module_id: DEFAULT_MODULE_ID,
    parent_id: null,
    number: `1.${id}`,
    title: `Rule ${id}`,
    content: 'text',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

export function makeIndexEntry(id: string, overrides: Partial<IndexEntry> = {}): IndexEntry {
  return {
    id,
    module_id: DEFAULT_MODULE_ID,
    parent_id: null,
    term: `Term ${id}`,
    definition: 'A definition.',
    notes: null,
    relations: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

export function makeGameDatum(id: string, overrides: Partial<GameDatum> = {}): GameDatum {
  return {
    id,
    module_id: DEFAULT_MODULE_ID,
    type: 'table',
    slug: id,
    name: `Table ${id}`,
    content: {},
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

export function makeManifestEntry(
  moduleId = DEFAULT_MODULE_ID,
  overrides: Partial<ManifestEntry> = {},
): ManifestEntry & { content: ManifestContent } {
  return {
    module_id: moduleId,
    version_id: 'v1',
    version_string: '1.0',
    released_at: '2024-01-01T00:00:00Z',
    revision: 0,
    ...overrides,
    content:
      overrides.content === null
        ? (null as unknown as ManifestContent)
        : (overrides.content ?? makeManifestContent(moduleId)),
  }
}

export function makeMembership(
  systemId = DEFAULT_SYSTEM_ID,
  config: MembershipConfig | null = null,
  overrides: Partial<Membership> = {},
): Membership {
  return {
    id: `membership-${systemId}`,
    system_id: systemId,
    user_id: 'user1',
    admin: false,
    proofreader: false,
    config,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

export function makeUser(id = 'user1', overrides: Partial<User> = {}): User {
  return {
    id,
    name: id === 'user1' ? 'Test User' : 'Other User',
    email: `${id}@example.com`,
    email_verified_at: '2024-01-01T00:00:00Z',
    super_admin: false,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

/** A memory router for view specs that need route state without the app router. */
export function createTestRouter(routes: RouteRecordRaw[] = [], initial = '/'): Router {
  const router = createRouter({ history: createMemoryHistory(), routes })
  void router.push(initial)
  return router
}

// ─── Fake adapter ────────────────────────────────────────────────────────────

interface DeferredState {
  pending: DeferredDraftRead[]
}

export interface FakeContentSource {
  /** `useApi().get` — Draft collections and the manifest. */
  readonly apiGet: Mock
  /** The authenticated `request` used for Released manifest URLs. */
  readonly request: Mock
  /** The saved-device read on the cache store. */
  readonly getCachedSourceContent: Mock

  readonly calls: {
    apiGet: ApiGetCall[]
    apiWrite: ApiWriteCall[]
    request: RequestCall[]
    savedCopy: SavedCopyCall[]
  }

  readonly syncCalls: SyncCall[]
  readonly draftSyncCalls: DraftSyncCall[]
  readonly draftCopyCalls: unknown[][]

  api(): Record<string, unknown>
  cacheStore(): Record<string, unknown>

  reset(): void

  seedSystem(options?: SeedSystemOptions): Promise<System>
  /** Register System/Module metadata for the `/systems/:id` read without hydrating the store. */
  seedServerSystem(options?: SeedSystemOptions): System
  /** Seed a saved System/Module projection readable through the cache store. */
  seedCachedSystem(options?: SeedCachedSystemOptions): void
  seedManifest(options: SeedManifestOptions | SeedManifestOptions[]): void
  seedCachedManifest(options: SeedManifestOptions | SeedManifestOptions[]): void
  seedDraftKind(options: SeedKindOptions): void
  seedReleasedKind(options: SeedKindOptions): void
  seedDraftContent(options?: SeedDraftContentOptions): void
  seedReleasedContent(options?: SeedReleasedContentOptions): void
  seedSavedCopy(options: SeedCopyOptions): void
  /** Remove a saved source copy so a read reports the kind as missing. */
  removeSavedCopy(options: Omit<SeedCopyOptions, 'items'>): void

  /** Seed a one-off response for an API call; an `Error` is thrown instead. */
  respondTo(method: ApiMethod, url: string, response: unknown): void

  /** Seed the next sync outcomes; `onSync` runs before the fake resolves. */
  seedSyncOutcome(
    outcome: CacheSyncOutcome | Error,
    options?: { onSync?: () => void; changedModuleIds?: string[] },
  ): void
  seedDraftSyncOutcome(
    outcome: DraftCacheOutcome | Error,
    options?: { onSync?: () => void },
  ): void

  /**
   * Simulate an editor's unsaved in-memory change to already-loaded content.
   * This is deliberately not a seed: it mutates the displayed copy so a spec
   * can prove the change is discarded when the source is switched. Seeding
   * loaded content still goes through fetch and the fake server/device reads.
   */
  simulateUnsavedEdit(
    moduleId: string,
    kind: ContentKind,
    entityId: string,
    patch: Record<string, unknown>,
  ): Promise<void>

  /**
   * Forget the content maps already loaded into the store so a spec can prove
   * how a view reloads. This is not a seed: the next read still goes through
   * the fake server/device boundaries.
   */
  clearLoadedContent(): Promise<void>

  /** Forget one loaded kind for a Module, as a next read would replace it. */
  clearLoadedKind(moduleId: string, kind: ContentKind): Promise<void>

  failDraft(moduleId?: string, kind?: ContentKind): void
  failReleased(moduleId?: string, kind?: ContentKind): void
  failManifest(): void
  recoverDraft(moduleId?: string, kind?: ContentKind): void
  recoverReleased(moduleId?: string, kind?: ContentKind): void

  deferDraftReads(): DeferredDraftReads
  /** Hold the next matching saved-device read open until the spec resolves it. */
  deferSavedReads(filter?: {
    source?: ContentMode
    kind?: ContentKind
    moduleId?: string
  }): DeferredSavedReads
  /** Hold the next GET for a URL open until the spec resolves it. */
  deferGet(url: string): DeferredGets

  draftReads(kind?: ContentKind, moduleId?: string): number
  releasedReads(kind?: ContentKind, moduleId?: string): number
  getReads(url: string): number
  writes(method?: Exclude<ApiMethod, 'get'>): ApiWriteCall[]
  savedReads(source?: ContentMode, kind?: ContentKind, moduleId?: string): number
  manifestReads(): number

  manifestEntry(moduleId?: string): ManifestEntry | undefined
  savedCopy(
    source: ContentMode,
    kind: ContentKind,
    moduleId?: string,
    systemId?: string,
  ): SavedCopy | undefined
}

export function createFakeContentSource(): FakeContentSource {
  const draftNetwork = new Map<string, unknown[]>()
  const releasedNetwork = new Map<string, unknown[]>()
  const savedCopies = new Map<string, SavedCopy>()
  const manifests = new Map<string, ManifestEntry[]>()
  const cachedManifests = new Map<string, ManifestEntry[]>()
  const serverSystems = new Map<string, { system: System; modules: Module[] }>()
  const draftFailures = new Set<string>()
  const releasedFailures = new Set<string>()
  const responses = new Map<string, unknown>()
  const calls = {
    apiGet: [] as ApiGetCall[],
    apiWrite: [] as ApiWriteCall[],
    request: [] as RequestCall[],
    savedCopy: [] as SavedCopyCall[],
  }
  const syncCalls: SyncCall[] = []
  const draftSyncCalls: DraftSyncCall[] = []
  const draftCopyCalls: unknown[][] = []
  const loading = ref(false)
  let manifestFailure = false
  let deferred: DeferredState | null = null
  let deferredSaved:
    | (DeferredSavedReads & {
        filter: { source?: ContentMode; kind?: ContentKind; moduleId?: string }
      })
    | null = null
  let deferredGets: DeferredGets | null = null
  let cachedSystem: { system: System; modules: Module[] } | undefined
  let syncOutcome: CacheSyncOutcome | Error = 'up-to-date'
  let syncOnSync: (() => void) | null = null
  let syncChangedModuleIds: string[] | undefined
  let draftSyncOutcome: DraftCacheOutcome | Error = 'no-content'
  let draftSyncOnSync: (() => void) | null = null


  function draftNetworkKey(systemId: string, moduleId: string, kind: ContentKind): string {
    return `${systemId}:${moduleId}:${kind}`
  }

  function releasedNetworkKey(moduleId: string, kind: ContentKind): string {
    return `${moduleId}:${kind}`
  }

  function matchesFailure(failures: Set<string>, moduleId: string, kind: ContentKind): boolean {
    return failures.has(kindFailureKey(moduleId, kind)) || failures.has(kindFailureKey(moduleId, '*'))
  }

  function setFailure(
    failures: Set<string>,
    moduleId: string,
    kind: ContentKind | undefined,
  ): void {
    if (kind === undefined) {
      for (const each of CONTENT_KINDS) failures.add(kindFailureKey(moduleId, each))
      failures.add(kindFailureKey(moduleId, '*'))
      return
    }
    failures.add(kindFailureKey(moduleId, kind))
  }

  function clearFailure(
    failures: Set<string>,
    moduleId: string,
    kind: ContentKind | undefined,
  ): void {
    if (kind === undefined) {
      for (const each of CONTENT_KINDS) failures.delete(kindFailureKey(moduleId, each))
      failures.delete(kindFailureKey(moduleId, '*'))
      return
    }
    failures.delete(kindFailureKey(moduleId, kind))
  }

  function manifestEntriesForSystem(systemId: string): ManifestEntry[] {
    return manifests.get(systemId) ?? []
  }

  async function handleGet(url: string, config?: { signal?: AbortSignal }): Promise<unknown> {
    calls.apiGet.push({ url, config })

    const deferredGet = takeDeferredGet(url)
    if (deferredGet) return deferredGet

    const seeded = responses.get(`get:${url}`)
    if (seeded !== undefined) {
      if (isThrownResponse(seeded)) throw seeded
      return seeded
    }

    const manifestMatch = /^\/systems\/([^/]+)\/manifest$/.exec(url)
    if (manifestMatch) {
      if (manifestFailure) throw { type: 'network' }
      return {
        ok: true,
        data: { data: { modules: manifestEntriesForSystem(manifestMatch[1]!) } },
      }
    }

    const modulesMatch = /^\/systems\/([^/]+)\/modules$/.exec(url)
    if (modulesMatch) {
      const server = serverSystems.get(modulesMatch[1]!)
      return server
        ? { ok: true, data: { data: server.modules } }
        : { ok: false, errors: { modules: ['Forbidden'] } }
    }

    const systemMatch = /^\/systems\/([^/]+)$/.exec(url)
    if (systemMatch) {
      const server = serverSystems.get(systemMatch[1]!)
      return server
        ? { ok: true, data: { data: server.system } }
        : { ok: false, errors: { system: ['Unavailable'] } }
    }

    const draftMatch = draftUrlPattern.exec(url)
    if (draftMatch) {
      const [, systemId, moduleId, suffix] = draftMatch
      const kind = kindFromDraftSuffix(suffix!)
      if (matchesFailure(draftFailures, moduleId!, kind)) throw { type: 'network' }
      const items = draftNetwork.get(draftNetworkKey(systemId!, moduleId!, kind)) ?? []
      if (deferred) {
        return new Promise((resolve) => {
          deferred!.pending.push({
            kind,
            moduleId: moduleId!,
            resolve: () => resolve({ ok: true, data: { data: items } }),
          })
        })
      }
      return { ok: true, data: { data: items } }
    }

    return { ok: false, errors: {} }
  }

  function takeDeferredGet(url: string): Promise<unknown> | null {
    if (!deferredGets) return null
    const pending = deferredGets.pending.find((entry) => entry.url === url)
    return pending?.promise ?? null
  }

  async function handleWrite(
    method: Exclude<ApiMethod, 'get'>,
    url: string,
    body?: unknown,
    config?: { signal?: AbortSignal },
  ): Promise<unknown> {
    calls.apiWrite.push({ method, url, body, config })
    const seeded = responses.get(`${method}:${url}`)
    if (seeded instanceof Error) throw seeded
    return seeded ?? { ok: true, data: { data: {} } }
  }

  /** A seeded rejection: an Error, or an API-error-shaped value like `{ type: 'network' }`. */
  function isThrownResponse(value: unknown): boolean {
    if (value instanceof Error) return true
    return (
      typeof value === 'object' &&
      value !== null &&
      'type' in value &&
      !('ok' in value)
    )
  }

  async function handleRequest(config: RequestCall): Promise<unknown> {
    calls.request.push(config)
    const url = config.url ?? ''
    const releasedMatch = releasedUrlPattern.exec(url)
    if (!releasedMatch) throw { type: 'network' }
    const [, moduleId, kind] = releasedMatch
    if (matchesFailure(releasedFailures, moduleId!, kind as ContentKind)) throw { type: 'network' }
    return releasedNetwork.get(releasedNetworkKey(moduleId!, kind as ContentKind)) ?? []
  }

  async function handleGetCachedSourceContent<T>(
    systemId: string,
    moduleId: string,
    source: ContentMode,
    kind: ContentKind,
  ): Promise<
    { source: ContentMode; items: T[]; versionId: string | null; cachedAt: number | null } | undefined
  > {
    calls.savedCopy.push({ systemId, moduleId, source, kind })

    if (
      deferredSaved &&
      (deferredSaved.filter.source === undefined || deferredSaved.filter.source === source) &&
      (deferredSaved.filter.kind === undefined || deferredSaved.filter.kind === kind) &&
      (deferredSaved.filter.moduleId === undefined || deferredSaved.filter.moduleId === moduleId)
    ) {
      return new Promise((resolve) => {
        deferredSaved!.pending.push({
          source,
          kind,
          moduleId,
          resolve: () => {
            const copy = savedCopies.get(copyKey(systemId, moduleId, source, kind))
            resolve(
              copy
                ? {
                    source,
                    items: copy.items as T[],
                    versionId: copy.versionId,
                    cachedAt: null,
                  }
                : undefined,
            )
          },
        })
      })
    }

    const copy = savedCopies.get(copyKey(systemId, moduleId, source, kind))
    if (!copy) return undefined
    return {
      source,
      items: copy.items as T[],
      versionId: copy.versionId,
      cachedAt: null,
    }
  }

  const getCachedManifest = vi.fn(
    async (systemId: string, moduleId: string): Promise<ManifestEntry | undefined> =>
      (cachedManifests.get(systemId) ?? []).find((entry) => entry.module_id === moduleId),
  )
  const getCachedSystem = vi.fn(
    async (systemId: string): Promise<{ system: System; modules: Module[] } | undefined> =>
      cachedSystem && cachedSystem.system.id === systemId ? cachedSystem : undefined,
  )
  const updateCachedSourceItems = vi.fn(
    async <T>(
      systemId: string,
      moduleId: string,
      source: ContentMode,
      kind: ContentKind,
      mutate: (items: T[]) => T[],
      options: { expectedVersionId?: string } = {},
    ): Promise<void> => {
      const copy = savedCopies.get(copyKey(systemId, moduleId, source, kind))
      if (!copy) return
      if (options.expectedVersionId && copy.versionId !== options.expectedVersionId) return
      copy.items = mutate(copy.items as T[])
    },
  )
  const recordDraftSystemCopy = vi.fn(async (...args: unknown[]): Promise<void> => {
    draftCopyCalls.push(args)
  })
  function defaultChangedModuleIds(systemId: string): string[] {
    const modules =
      serverSystems.get(systemId)?.modules ?? (cachedSystem?.system.id === systemId ? cachedSystem.modules : [])
    return modules.map((module) => module.id)
  }

  const syncSystem = vi.fn(
    async (
      systemId: string,
      signal?: AbortSignal,
      options?: SyncSystemOptions,
    ): Promise<unknown> => {
      syncCalls.push({ systemId, signal })
      syncOnSync?.()
      if (syncOutcome instanceof Error) throw syncOutcome
      const outcome = syncOutcome
      const changedModuleIds =
        syncChangedModuleIds ?? (outcome === 'pinned' ? defaultChangedModuleIds(systemId) : [])
      if (outcome !== 'request-failed' && outcome !== 'skipped') {
        options?.onChangedModuleIds?.(changedModuleIds)
      }
      return outcome
    },
  )
  const syncDraftSystem = vi.fn(
    async (systemId: string, moduleIds: string[], signal?: AbortSignal): Promise<unknown> => {
      draftSyncCalls.push({ systemId, moduleIds, signal })
      draftSyncOnSync?.()
      if (draftSyncOutcome instanceof Error) throw draftSyncOutcome
      return draftSyncOutcome
    },
  )
  const loadRegistry = vi.fn(async (): Promise<void> => {})

  const api = {
    get: vi.fn(handleGet),
    post: vi.fn((url: string, body?: unknown, config?: { signal?: AbortSignal }) =>
      handleWrite('post', url, body, config),
    ),
    put: vi.fn((url: string, body?: unknown, config?: { signal?: AbortSignal }) =>
      handleWrite('put', url, body, config),
    ),
    del: vi.fn((url: string, body?: unknown, config?: { signal?: AbortSignal }) =>
      handleWrite('del', url, body, config),
    ),
    patch: vi.fn((url: string, body?: unknown, config?: { signal?: AbortSignal }) =>
      handleWrite('patch', url, body, config),
    ),
    loading,
  }

  const cacheStore = {
    getCachedSourceContent: vi.fn(handleGetCachedSourceContent),
    getCachedManifest,
    getCachedSystem,
    updateCachedSourceItems,
    recordDraftSystemCopy,
    syncSystem,
    syncDraftSystem,
    loadRegistry,
  }

  const request = vi.fn(handleRequest)

  function seedManifestEntry(options: SeedManifestOptions): ManifestEntry {
    const entry: ManifestEntry = {
      module_id: options.moduleId,
      version_id: options.versionId ?? 'v1',
      version_string: options.versionString ?? '1.0',
      released_at: '2024-01-01T00:00:00Z',
      revision: options.revision ?? 0,
      content:
        options.content === null ? null : (options.content ?? makeManifestContent(options.moduleId)),
    }
    return entry
  }

  function installManifest(
    target: Map<string, ManifestEntry[]>,
    systemId: string,
    options: SeedManifestOptions,
  ): void {
    const entries = target.get(systemId) ?? []
    const next = entries.filter((entry) => entry.module_id !== options.moduleId)
    next.push(seedManifestEntry(options))
    target.set(systemId, next)
  }

  const source: FakeContentSource = {
    apiGet: api.get,
    request,
    getCachedSourceContent: cacheStore.getCachedSourceContent,
    calls,
    syncCalls,
    draftSyncCalls,
    draftCopyCalls,

    api(): Record<string, unknown> {
      return api
    },

    cacheStore(): Record<string, unknown> {
      return cacheStore
    },

    reset(): void {
      draftNetwork.clear()
      releasedNetwork.clear()
      savedCopies.clear()
      manifests.clear()
      cachedManifests.clear()
      serverSystems.clear()
      draftFailures.clear()
      releasedFailures.clear()
      responses.clear()
      calls.apiGet.length = 0
      calls.apiWrite.length = 0
      calls.request.length = 0
      calls.savedCopy.length = 0
      syncCalls.length = 0
      draftSyncCalls.length = 0
      draftCopyCalls.length = 0
      manifestFailure = false
      deferred = null
      deferredSaved = null
      deferredGets = null
      cachedSystem = undefined
      syncOutcome = 'up-to-date'
      syncOnSync = null
      syncChangedModuleIds = undefined
      draftSyncOutcome = 'no-content'
      draftSyncOnSync = null

      api.get.mockReset()
      api.get.mockImplementation(handleGet)
      api.post.mockClear()
      api.put.mockClear()
      api.del.mockClear()
      api.patch.mockClear()
      request.mockReset()
      request.mockImplementation(handleRequest)
      cacheStore.getCachedSourceContent.mockReset()
      cacheStore.getCachedSourceContent.mockImplementation(handleGetCachedSourceContent)
      getCachedManifest.mockReset()
      getCachedManifest.mockImplementation(
        async (systemId: string, moduleId: string) =>
          (cachedManifests.get(systemId) ?? []).find((entry) => entry.module_id === moduleId),
      )
      getCachedSystem.mockReset()
      getCachedSystem.mockImplementation(
        async (systemId: string) =>
          cachedSystem && cachedSystem.system.id === systemId ? cachedSystem : undefined,
      )
      updateCachedSourceItems.mockReset()
      updateCachedSourceItems.mockImplementation(
        async <T>(
          systemId: string,
          moduleId: string,
          sourceMode: ContentMode,
          kind: ContentKind,
          mutate: (items: T[]) => T[],
          options: { expectedVersionId?: string } = {},
        ) => {
          const copy = savedCopies.get(copyKey(systemId, moduleId, sourceMode, kind))
          if (!copy) return
          if (options.expectedVersionId && copy.versionId !== options.expectedVersionId) return
          copy.items = mutate(copy.items as T[])
        },
      )
      recordDraftSystemCopy.mockReset()
      recordDraftSystemCopy.mockImplementation(async (...args: unknown[]) => {
        draftCopyCalls.push(args)
      })
      syncSystem.mockReset()
      syncSystem.mockImplementation(
        async (
          systemId: string,
          signal?: AbortSignal,
          options?: SyncSystemOptions,
        ) => {
          syncCalls.push({ systemId, signal })
          syncOnSync?.()
          if (syncOutcome instanceof Error) throw syncOutcome
          const outcome = syncOutcome
          const changedModuleIds =
            syncChangedModuleIds ?? (outcome === 'pinned' ? defaultChangedModuleIds(systemId) : [])
          if (outcome !== 'request-failed' && outcome !== 'skipped') {
            options?.onChangedModuleIds?.(changedModuleIds)
          }
          return outcome
        },
      )
      syncDraftSystem.mockReset()
      syncDraftSystem.mockImplementation(
        async (systemId: string, moduleIds: string[], signal?: AbortSignal) => {
          draftSyncCalls.push({ systemId, moduleIds, signal })
          draftSyncOnSync?.()
          if (draftSyncOutcome instanceof Error) throw draftSyncOutcome
          return draftSyncOutcome
        },
      )
      loadRegistry.mockReset()
      loadRegistry.mockImplementation(async () => {})
    },

    seedServerSystem(options: SeedSystemOptions = {}): System {
      const systemId = options.id ?? DEFAULT_SYSTEM_ID
      const system = makeSystem(systemId, options.slug ? { slug: options.slug } : {})
      if (options.permissions) {
        system.permissions = { ...system.permissions, ...options.permissions }
      }
      if (options.config === null) system.config = null
      else if (options.config) system.config = { ...system.config!, ...options.config }

      const moduleSpecs = options.modules ?? [{ id: DEFAULT_MODULE_ID }]
      const modules = moduleSpecs.map((spec) =>
        makeModule({
          id: spec.id ?? DEFAULT_MODULE_ID,
          slug: spec.slug,
          name: spec.name,
          systemId,
          isCore: spec.isCore,
          sortOrder: spec.sortOrder,
          permissions: spec.permissions,
        }),
      )
      serverSystems.set(systemId, { system, modules })
      return system
    },

    async seedSystem(options: SeedSystemOptions = {}): Promise<System> {
      const system = source.seedServerSystem(options)
      const systemId = system.id
      const moduleSpecs = options.modules ?? [{ id: DEFAULT_MODULE_ID }]
      const modules = serverSystems.get(systemId)!.modules

      const { useSystemStore } = await import('@/stores/system')
      const systemStore = useSystemStore()
      systemStore.currentSystem = system
      systemStore.modulesBySystem[systemId] = modules
      systemStore.deviceOnlyModuleIds = new Set(
        moduleSpecs
          .filter((spec) => spec.deviceOnly)
          .map((spec) => spec.id ?? DEFAULT_MODULE_ID),
      )
      return system
    },

    seedCachedSystem(options: SeedCachedSystemOptions = {}): void {
      const systemId = options.system?.id ?? DEFAULT_SYSTEM_ID
      const system = options.system ?? makeSystem(systemId)
      const moduleSpecs = options.modules ?? [{ id: DEFAULT_MODULE_ID }]
      const modules = moduleSpecs.map((spec) =>
        makeModule({
          id: spec.id ?? DEFAULT_MODULE_ID,
          slug: spec.slug,
          name: spec.name,
          systemId,
          isCore: spec.isCore,
          sortOrder: spec.sortOrder,
          permissions: spec.permissions,
        }),
      )
      cachedSystem = { system, modules }
      if (options.manifest ?? true) {
        for (const module of modules) {
          installManifest(cachedManifests, systemId, { moduleId: module.id })
        }
      }
    },

    seedManifest(options): void {
      const specs = Array.isArray(options) ? options : [options]
      for (const spec of specs) {
        installManifest(manifests, spec.systemId ?? DEFAULT_SYSTEM_ID, spec)
      }
    },

    seedCachedManifest(options): void {
      const specs = Array.isArray(options) ? options : [options]
      for (const spec of specs) {
        installManifest(cachedManifests, spec.systemId ?? DEFAULT_SYSTEM_ID, spec)
      }
    },

    seedDraftKind({ systemId = DEFAULT_SYSTEM_ID, moduleId = DEFAULT_MODULE_ID, kind, items }): void {
      draftNetwork.set(draftNetworkKey(systemId, moduleId, kind), items)
      clearFailure(draftFailures, moduleId, kind)
    },

    seedReleasedKind({ moduleId = DEFAULT_MODULE_ID, kind, items }): void {
      releasedNetwork.set(releasedNetworkKey(moduleId, kind), items)
      clearFailure(releasedFailures, moduleId, kind)
    },

    seedDraftContent({
      systemId = DEFAULT_SYSTEM_ID,
      moduleId = DEFAULT_MODULE_ID,
      rules,
      index,
      gameData,
    } = {}): void {
      if (rules) source.seedDraftKind({ systemId, moduleId, kind: 'rules', items: rules })
      if (index) source.seedDraftKind({ systemId, moduleId, kind: 'index', items: index })
      if (gameData)
        source.seedDraftKind({ systemId, moduleId, kind: 'game-data', items: gameData })
    },

    seedReleasedContent({
      systemId = DEFAULT_SYSTEM_ID,
      moduleId = DEFAULT_MODULE_ID,
      versionId = 'v1',
      revision = 0,
      rules,
      index,
      gameData,
    } = {}): void {
      source.seedManifest({ systemId, moduleId, versionId, revision })
      if (rules) source.seedReleasedKind({ moduleId, kind: 'rules', items: rules })
      if (index) source.seedReleasedKind({ moduleId, kind: 'index', items: index })
      if (gameData) source.seedReleasedKind({ moduleId, kind: 'game-data', items: gameData })
    },

    seedSavedCopy({
      systemId = DEFAULT_SYSTEM_ID,
      moduleId = DEFAULT_MODULE_ID,
      source: sourceMode,
      kind,
      items,
      versionId = sourceMode === 'release' ? 'v1' : null,
    }: SeedCopyOptions): void {
      savedCopies.set(copyKey(systemId, moduleId, sourceMode, kind), {
        source: sourceMode,
        versionId,
        items,
      })
    },

    removeSavedCopy({
      systemId = DEFAULT_SYSTEM_ID,
      moduleId = DEFAULT_MODULE_ID,
      source: sourceMode,
      kind,
    }: Omit<SeedCopyOptions, 'items'>): void {
      savedCopies.delete(copyKey(systemId, moduleId, sourceMode, kind))
    },

    respondTo(method: ApiMethod, url: string, response: unknown): void {
      responses.set(`${method}:${url}`, response)
    },

    seedSyncOutcome(outcome, options = {}): void {
      syncOutcome = outcome
      syncOnSync = options.onSync ?? null
      syncChangedModuleIds = options.changedModuleIds
    },

    seedDraftSyncOutcome(outcome, options = {}): void {
      draftSyncOutcome = outcome
      draftSyncOnSync = options.onSync ?? null
    },

    async simulateUnsavedEdit(
      moduleId: string,
      kind: ContentKind,
      entityId: string,
      patch: Record<string, unknown>,
    ): Promise<void> {
      const { useContentStore } = await import('@/stores/content')
      const store = useContentStore()
      const map =
        kind === 'rules'
          ? store.rulesByModule
          : kind === 'index'
            ? store.indexEntriesByModule
            : store.gameDataByModule
      const items = map[moduleId] as Array<Record<string, unknown>> | undefined
      const entity = items?.find((item) => item.id === entityId)
      if (!entity) {
        throw new Error(`No loaded ${kind} entity ${entityId} in Module ${moduleId}`)
      }
      Object.assign(entity, patch)
    },

    async clearLoadedContent(): Promise<void> {
      const { useContentStore } = await import('@/stores/content')
      const store = useContentStore()
      store.rulesByModule = {}
      store.indexEntriesByModule = {}
      store.gameDataByModule = {}
    },

    async clearLoadedKind(moduleId: string, kind: ContentKind): Promise<void> {
      const { useContentStore } = await import('@/stores/content')
      const store = useContentStore()
      const map =
        kind === 'rules'
          ? store.rulesByModule
          : kind === 'index'
            ? store.indexEntriesByModule
            : store.gameDataByModule
      delete map[moduleId]
    },

    failDraft(moduleId = DEFAULT_MODULE_ID, kind): void {
      setFailure(draftFailures, moduleId, kind)
    },

    failReleased(moduleId = DEFAULT_MODULE_ID, kind): void {
      setFailure(releasedFailures, moduleId, kind)
    },

    failManifest(): void {
      manifestFailure = true
    },

    recoverDraft(moduleId = DEFAULT_MODULE_ID, kind): void {
      clearFailure(draftFailures, moduleId, kind)
    },

    recoverReleased(moduleId = DEFAULT_MODULE_ID, kind): void {
      clearFailure(releasedFailures, moduleId, kind)
    },

    deferDraftReads(): DeferredDraftReads {
      const pending: DeferredDraftRead[] = []
      deferred = { pending }
      return {
        pending,
        resolve(index: number): void {
          pending[index]?.resolve()
        },
      }
    },

    deferSavedReads(filter = {}): DeferredSavedReads {
      const pending: DeferredSavedRead[] = []
      const holder = {
        pending,
        filter,
        resolve(index: number): void {
          pending[index]?.resolve()
        },
      }
      deferredSaved = holder
      return holder
    },

    deferGet(url: string): DeferredGets {
      let holder = deferredGets
      if (!holder) {
        const pending: DeferredGet[] = []
        holder = {
          pending,
          resolve(index: number, response?: unknown): void {
            pending[index]?.resolve(response)
          },
        }
        deferredGets = holder
      }
      let resolve!: (response?: unknown) => void
      const promise = new Promise<unknown>((done) => {
        resolve = done
      })
      holder.pending.push({ url, promise, resolve })
      return holder
    },

    draftReads(kind, moduleId = DEFAULT_MODULE_ID): number {
      return calls.apiGet.filter(({ url }) => {
        const match = draftUrlPattern.exec(url)
        if (!match) return false
        if (match[2] !== moduleId) return false
        if (!kind) return true
        return kindFromDraftSuffix(match[3]!) === kind
      }).length
    },

    getReads(url: string): number {
      return calls.apiGet.filter((call) => call.url === url).length
    },

    writes(method?: Exclude<ApiMethod, 'get'>): ApiWriteCall[] {
      return method
        ? calls.apiWrite.filter((call) => call.method === method)
        : [...calls.apiWrite]
    },

    releasedReads(kind, moduleId = DEFAULT_MODULE_ID): number {
      return calls.request.filter(({ url }) => {
        const match = releasedUrlPattern.exec(url ?? '')
        if (!match) return false
        if (match[1] !== moduleId) return false
        if (!kind) return true
        return match[2] === kind
      }).length
    },

    savedReads(sourceMode, kind, moduleId = DEFAULT_MODULE_ID): number {
      return calls.savedCopy.filter(
        (call) =>
          (sourceMode === undefined || call.source === sourceMode) &&
          (kind === undefined || call.kind === kind) &&
          (moduleId === undefined || call.moduleId === moduleId),
      ).length
    },

    manifestReads(): number {
      return calls.apiGet.filter(({ url }) => /^\/systems\/[^/]+\/manifest$/.test(url)).length
    },

    manifestEntry(moduleId = DEFAULT_MODULE_ID): ManifestEntry | undefined {
      return manifestEntriesForSystem(DEFAULT_SYSTEM_ID).find(
        (entry) => entry.module_id === moduleId,
      )
    },

    savedCopy(sourceMode, kind, moduleId = DEFAULT_MODULE_ID, systemId = DEFAULT_SYSTEM_ID) {
      return savedCopies.get(copyKey(systemId, moduleId, sourceMode, kind))
    },
  }

  return source
}

/** The singleton fake installed into the three mocked boundaries by a spec. */
export const contentSource = createFakeContentSource()
