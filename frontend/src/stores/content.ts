import { ref, computed, markRaw, watch, type ComputedRef } from 'vue'
import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { useOnline } from '@/composables/useOnline'
import { isCancellation, request } from '@/lib/http'
import type { ApiResult } from '@/lib/http'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import { useReaderContextStore } from '@/stores/readerContext'
import { useReaderSessionStore } from '@/stores/readerSession'
import type { ReaderSessionHandle } from '@/stores/readerSession'
import { useCacheStore } from '@/stores/cacheStore'
import type {
  CacheTarget,
  CacheSyncOutcome,
  CachedSourceContent,
  LiveCacheOutcome,
} from '@/stores/cacheStore'
import {
  parseRuleRange,
  parseRuleReference,
  type RuleLinkContext,
  type RuleLinkState,
} from '@/lib/ruleReferences'
import type {
  Rule,
  IndexEntry,
  Module,
  ModulePermissions,
  GameDatum,
  ManifestEntry,
  ContentMode,
  ApiCollection,
  ApiResource,
  UpdateRuleRequest,
  UpdateIndexEntryRequest,
  BrokenReference,
  RuleDeletionMode,
} from '@/types/domain'

/**
 * Normalize released content entities so they are keyed by the original live
 * entity id rather than the snapshot id. Released snapshots carry both the
 * snapshot `id` and a stable reference (`rule_id` / `index_entry_id` /
 * `game_datum_id`) to the original live entity, plus a `parent_id` that points
 * at a sibling *snapshot* id. Re-keying on the stable id keeps bookmarks,
 * history, proofreads and the various `*ById` lookups consistent across Draft,
 * Release and offline.
 */
function normalizeRules(items: Rule[]): Rule[] {
  const idBySnapshot = new Map<string, string>()
  for (const rule of items) {
    if (rule.rule_id) idBySnapshot.set(rule.id, rule.rule_id)
  }
  return items.map((rule) =>
    markRaw({
      ...rule,
      id: rule.rule_id ?? rule.id,
      parent_id:
        rule.parent_id === null ? null : (idBySnapshot.get(rule.parent_id) ?? rule.parent_id),
      content: rule.content.split('<br>').join('\n'),
    }),
  )
}

function normalizeIndexEntries(items: IndexEntry[]): IndexEntry[] {
  const idBySnapshot = new Map<string, string>()
  for (const entry of items) {
    if (entry.index_entry_id) idBySnapshot.set(entry.id, entry.index_entry_id)
  }
  return items.map((entry) =>
    markRaw({
      ...entry,
      id: entry.index_entry_id ?? entry.id,
      parent_id:
        entry.parent_id === null ? null : (idBySnapshot.get(entry.parent_id) ?? entry.parent_id),
    }),
  )
}

function normalizeGameData(items: GameDatum[]): GameDatum[] {
  return items.map((datum) =>
    markRaw({
      ...datum,
      id: datum.game_datum_id ?? datum.id,
    }),
  )
}

export const useContentStore = defineStore('content', () => {
  const { get, put, del, loading } = useApi()
  const systemStore = useSystemStore()
  const membershipStore = useMembershipStore()
  const readerContextStore = useReaderContextStore()
  const readerSession = useReaderSessionStore()
  const cacheStore = useCacheStore()
  const { offline } = useOnline()

  const rulesByModule = ref<Record<string, Rule[]>>({})
  const indexEntriesByModule = ref<Record<string, IndexEntry[]>>({})
  const gameDataByModule = ref<Record<string, GameDatum[]>>({})
  const manifestByModule = ref<Record<string, ManifestEntry>>({})
  const viewMode = ref<ContentMode>('draft')
  const liveSessionActive = ref(false)
  // A signed-out device reader uses the content sources saved on this device.
  // The view sets this because only it knows the auth state; `offline` is
  // handled alongside.
  const localReader = ref(false)
  // Modules with a Live copy already stored on this device. Reading a cached
  // copy never requires current server Live permission; permissions only gate
  // new downloads, updates, and writes.
  const cachedLiveModuleIds = ref<Set<string>>(new Set())

  // Loading, refresh, and cache-sync state belong to the active reader session.
  // An operation from an earlier session can never clear or overwrite it.
  const offlineSyncError = computed((): string | null => readerSession.syncError)
  const offlineSyncInProgress = computed((): boolean => readerSession.syncing)
  // True while the reader is showing an existing device copy whose update has
  // not completed. It lets the UI distinguish a saved copy from fresh content.
  const deviceCopyStale = computed((): boolean => readerSession.stale)
  const viewSwitching = computed((): boolean => readerSession.switching)

  type ContentKind = 'rules' | 'index' | 'game-data'

  /** Per-Module content maps for whatever source the reader is displaying. */
  interface ContentMaps {
    rules: Record<string, Rule[]>
    index: Record<string, IndexEntry[]>
    gameData: Record<string, GameDatum[]>
  }

  interface LoadOptions {
    /** The reader session that owns the load. */
    session?: ReaderSessionHandle
    /** Where to write loaded content; defaults to the active reader maps. */
    maps?: ContentMaps
  }

  function activeMaps(): ContentMaps {
    return {
      rules: rulesByModule.value,
      index: indexEntriesByModule.value,
      gameData: gameDataByModule.value,
    }
  }

  const contentLoadFailures = ref<Record<string, Partial<Record<ContentKind, true>>>>({})
  const manifestLoadFailed = ref(false)

  /** The active reader session for a System, opening one when none is open. */
  function sessionFor(systemId: string): ReaderSessionHandle {
    return readerSession.ensure(systemId)
  }

  /**
   * Forget everything that belongs to the System being left. The reader-session
   * identity itself is owned by `SystemView`, which starts the next session
   * before calling this.
   */
  function clearContentForSystemChange(): void {
    clearPerModuleContent()
    contentLoadFailures.value = {}
    manifestLoadFailed.value = false
    manifestByModule.value = {}
    cachedLiveModuleIds.value = new Set()
    viewMode.value = 'draft'
    liveSessionActive.value = false
    readerContextStore.endSession()
  }

  // ---------------------------------------------------------------------------
  // Derived state
  // ---------------------------------------------------------------------------

  const selectedModuleId = computed((): string | null => {
    const systemId = systemStore.currentSystem?.id ?? null
    const sessionSelected = readerContextStore.sessionSelectedModuleId(systemId)
    if (sessionSelected !== undefined) return sessionSelected

    const membership = membershipStore.membership
    if (membership) return membership.config?.selected_module_id ?? null
    // No reader session and no membership: a signed-out or cold-offline reader
    // keeps the last selection made on this device.
    return readerContextStore.selectedModuleId(systemId)
  })

  /**
   * Start the reader session for the open System. A signed-in, online reader
   * starts from the account membership (seeding the device copy only when it has
   * none yet); a signed-out or offline reader starts from the device copy. Once
   * started, later membership responses do not reset the active context.
   */
  function beginReaderSession(): void {
    const systemId = systemStore.currentSystem?.id
    if (!systemId) return
    if (readerContextStore.sessionSelectedModuleId(systemId) !== undefined) return

    const membership = membershipStore.membership
    if (!readOnly.value && membership) {
      const context = {
        selectedModuleId: membership.config?.selected_module_id ?? null,
        bookmarks: membership.config?.bookmarks ?? [],
      }
      readerContextStore.beginSession(systemId, context)
      if (!readerContextStore.hasSavedContext(systemId)) {
        readerContextStore.remember(systemId, context)
      }
      return
    }

    readerContextStore.beginSession(systemId, readerContextStore.savedContext(systemId))
  }

  /** The system's single core module (guaranteed by the backend invariant). */
  const coreModule = computed((): Module | undefined => {
    return systemStore.modules.find((m) => m.is_core)
  })

  const activeModules = computed((): Module[] => {
    const core = coreModule.value
    const selectedId = selectedModuleId.value

    const rest: Module[] = []
    if (selectedId) {
      const selected = systemStore.modules.find((m) => m.id === selectedId)
      if (selected && selected.id !== core?.id) rest.push(selected)
    }
    rest.sort((a, b) => a.sort_order - b.sort_order)

    return core ? [core, ...rest] : []
  })

  /**
   * Every module with content the current user can read in the current source
   * mode, active or not. Loading all of them keeps cross-module Rule links
   * resolvable without changing the browsing selection.
   */
  const readableModules = computed((): Module[] => {
    const modules = systemStore.modules.filter((m) => canReadInCurrentMode(m.id))
    const core = modules.find((m) => m.is_core)
    const rest = modules.filter((m) => !m.is_core).sort((a, b) => a.sort_order - b.sort_order)
    return core ? [core, ...rest] : rest
  })

  /**
   * The selected module for singular surfaces such as the SOP, or core when
   * none is selected. The Index separately combines core and selected entries.
   */
  const singularModule = computed((): Module | undefined => {
    const selectedId = selectedModuleId.value
    if (!selectedId) return coreModule.value
    return systemStore.modules.find((m) => m.id === selectedId) ?? coreModule.value
  })

  /**
   * Top-level rules across the active modules, ordered module-first (core, then
   * non-core by `sort_order`) and by `sort_order` within each module.
   *
   * Used only by `global_rule_numbers` systems, which render the whole system as
   * one flat tree without per-module headers.
   */
  const flatRootRules = computed((): Rule[] => {
    const roots: Rule[] = []
    for (const mod of activeModules.value) {
      const moduleRoots = (rulesByModule.value[mod.id] ?? [])
        .filter((r) => r.parent_id === null)
        .sort((a, b) => a.sort_order - b.sort_order)
      roots.push(...moduleRoots)
    }

    return roots
  })

  /**
   * The current user's permission map for the given module, as supplied by the
   * API. Falls back to null when the module (or its permissions) are unknown.
   */
  function permissionsFor(moduleId: string): ModulePermissions | null {
    return systemStore.modules.find((m) => m.id === moduleId)?.permissions ?? null
  }

  /**
   * Whether the API permission map grants Live reading for this Module.
   */
  function canViewLive(moduleId: string): boolean {
    return permissionsFor(moduleId)?.['content.view_live'] ?? false
  }

  /**
   * Whether the current user can read this module's latest released snapshot.
   */
  function canViewReleased(moduleId: string): boolean {
    return permissionsFor(moduleId)?.['content.view_released'] ?? false
  }

  /**
   * Whether the current server response permits fetching or updating this
   * Module's released content. A device-only Module keeps its cached read
   * capability but must never be refreshed from the server for this account.
   */
  function canFetchReleased(moduleId: string): boolean {
    return canViewReleased(moduleId) && !systemStore.isDeviceOnlyModule(moduleId)
  }

  /**
   * Whether this reader may only use content already saved on the device.
   * Offline readers and signed-out guests have the same read-only capabilities:
   * no new downloads, content updates, or server-backed changes.
   */
  const readOnly = computed((): boolean => offline.value || localReader.value)

  function setLocalReader(value: boolean): void {
    localReader.value = value
  }

  /** Whether this Module has a Live copy stored on the device. */
  function hasCachedLive(moduleId: string): boolean {
    return cachedLiveModuleIds.value.has(moduleId)
  }

  /**
   * Whether this Module's Live source is readable. A saved copy stays readable
   * without server permission; an open in-memory Live session also survives a
   * temporary disconnect. Server permission merely enables a new download.
   */
  function canReadLive(moduleId: string): boolean {
    if (localReader.value) return hasCachedLive(moduleId)
    if (offline.value) {
      return hasCachedLive(moduleId) || (liveSessionActive.value && canViewLive(moduleId))
    }
    return canViewLive(moduleId) || hasCachedLive(moduleId)
  }

  /**
   * Whether this module's content is currently served from the live draft
   * source (as opposed to a released snapshot).
   */
  function usesLiveContent(moduleId: string): boolean {
    return effectiveViewMode.value === 'draft' && canReadLive(moduleId)
  }

  /** The source a module's content is currently served from. */
  function contentModeFor(moduleId: string): ContentMode {
    return usesLiveContent(moduleId) ? 'draft' : 'release'
  }

  /**
   * Whether this module has a released snapshot available to read.
   */
  function hasReleasedContent(moduleId: string): boolean {
    const entry = manifestByModule.value[moduleId]
    return entry?.content != null && entry.version_id != null
  }

  function isUnavailable(moduleId: string): boolean {
    return !canReadLive(moduleId) && !canViewReleased(moduleId)
  }

  /**
   * Whether the module is readable in the one source mode the user is in.
   * Draft reads only Live-capable or device-saved Live modules; Release reads
   * only released modules. The main viewer never mixes the two sources.
   */
  function canReadInCurrentMode(moduleId: string): boolean {
    return effectiveViewMode.value === 'draft' ? canReadLive(moduleId) : canViewReleased(moduleId)
  }

  function recordLoadFailure(moduleId: string, kind: ContentKind): void {
    const failures = contentLoadFailures.value[moduleId] ?? {}
    contentLoadFailures.value[moduleId] = { ...failures, [kind]: true }
  }

  function clearLoadFailure(moduleId: string, kind: ContentKind): void {
    const failures = contentLoadFailures.value[moduleId]
    if (!failures?.[kind]) return
    const next = { ...failures }
    delete next[kind]
    if (Object.keys(next).length === 0) delete contentLoadFailures.value[moduleId]
    else contentLoadFailures.value[moduleId] = next
  }

  function hasRuleLoadFailure(moduleId: string): boolean {
    return manifestLoadFailed.value || contentLoadFailures.value[moduleId]?.rules === true
  }

  /**
   * Whether this Module's game data could not be loaded, so an empty list must
   * not be read as confirmed absence. Already-loaded game data is preserved;
   * this only reports the failure. In Release mode a failed manifest leaves the
   * released game data unverified even when an older manifest entry is retained.
   */
  function hasGameDataLoadFailure(moduleId: string): boolean {
    if (contentLoadFailures.value[moduleId]?.['game-data']) return true
    if (!canReadInCurrentMode(moduleId)) return false
    return !usesLiveContent(moduleId) && manifestLoadFailed.value
  }

  const hasContentLoadFailures = computed(
    (): boolean => manifestLoadFailed.value || Object.keys(contentLoadFailures.value).length > 0,
  )

  function isRuleAvailable(ruleId: string): boolean {
    return rulesById.value.has(ruleId)
  }

  function setViewMode(mode: ContentMode): void {
    viewMode.value = mode
  }

  /**
   * Switch the global view mode and reload the active content for that source.
   * UI callers await this so a bookmark/history target is resolvable before
   * navigation. The target is loaded into a one-shot staging map and swapped in
   * atomically, so the previous source is never presented as the selected one
   * and an open Rule/editor stays mounted while a slow target loads. Nothing
   * from the outgoing source is kept after the swap.
   */
  async function switchViewMode(mode: ContentMode): Promise<void> {
    if (viewMode.value === mode) return
    if (!isSourceAvailable(mode)) return
    if (readerSession.switching) return

    const systemId = systemStore.currentSystem?.id
    const session = systemId ? sessionFor(systemId) : null
    readerSession.switching = true

    try {
      viewMode.value = mode
      if (systemId) readerContextStore.setSourceMode(systemId, mode)
      if (!session || !systemId) return

      contentLoadFailures.value = {}
      const target: ContentMaps = { rules: {}, index: {}, gameData: {} }
      await loadMissingModules(systemId, readableModules.value, { session, maps: target })
      if (!readerSession.isCurrent(session) || viewMode.value !== mode) return

      rulesByModule.value = target.rules
      indexEntriesByModule.value = target.index
      gameDataByModule.value = target.gameData
    } finally {
      if (session ? readerSession.isCurrent(session) : true) readerSession.switching = false
    }
  }

  /**
   * Whether the current user can edit this module's content.
   */
  function canEditModule(moduleId: string): boolean {
    return permissionsFor(moduleId)?.['content.edit'] ?? false
  }

  /** Whether the Draft source is readable on this device right now. */
  const draftSourceAvailable = computed((): boolean =>
    systemStore.modules.some((m) => canReadLive(m.id)),
  )

  /** Whether the Released source is readable on this device right now. */
  const releaseSourceAvailable = computed((): boolean =>
    systemStore.modules.some((m) => canViewReleased(m.id)),
  )

  function isSourceAvailable(mode: ContentMode): boolean {
    return mode === 'draft' ? draftSourceAvailable.value : releaseSourceAvailable.value
  }

  /**
   * Whether the Draft/Released control should be offered. A cached Live copy
   * makes Draft available even while offline or signed out; online permission
   * can additionally expose a Live source that may still be downloaded.
   */
  const canSwitchView = draftSourceAvailable

  /**
   * The mode the reader is effectively in. An explicit saved source wins, so a
   * missing Draft copy is reported instead of silently showing Released. With
   * no saved choice, Draft is used only when its source is actually available;
   * otherwise the reader stays on Released.
   */
  const effectiveViewMode = computed((): ContentMode => {
    if (viewMode.value === 'release') return 'release'
    const systemId = systemStore.currentSystem?.id ?? null
    if (readerContextStore.sourceMode(systemId) === 'draft') return 'draft'
    return draftSourceAvailable.value ? 'draft' : 'release'
  })

  /** True when the selected source has no readable content on this device. */
  const selectedSourceMissing = computed((): boolean => {
    if (systemStore.modules.length === 0) return false
    return !isSourceAvailable(effectiveViewMode.value)
  })

  /**
   * True when the reader is showing a saved Draft copy whose Live access the
   * current account cannot verify. The copy stays readable but read-only.
   */
  const liveAccessUnverified = computed((): boolean => {
    if (readOnly.value || effectiveViewMode.value !== 'draft') return false
    return [...cachedLiveModuleIds.value].some((moduleId) => !canViewLive(moduleId))
  })

  watch(
    [offline, viewMode, canSwitchView, localReader],
    ([isOffline, mode, canSwitch, deviceLocal]): void => {
      if (deviceLocal || !canSwitch || mode === 'release') {
        liveSessionActive.value = false
      } else if (!isOffline) {
        liveSessionActive.value = true
      }
    },
    { immediate: true },
  )

  const releaseViewEmpty = computed(
    (): boolean =>
      viewMode.value === 'release' &&
      activeModules.value.length > 0 &&
      activeModules.value.every((m) => !manifestByModule.value[m.id]?.content),
  )

  const allRules = computed((): Rule[] =>
    activeModules.value.flatMap((m) => rulesByModule.value[m.id] ?? []),
  )

  /**
   * Rules from every module with loaded content, active or not. Used for
   * system-wide reference lookup; display surfaces still use `allRules` so a
   * selected expansion does not leak into the reading view.
   */
  const allLoadedRules = computed((): Rule[] => Object.values(rulesByModule.value).flat())

  /**
   * O(1) lookup by rule.id across every loaded module. Reading, bookmarks, and
   * history can therefore open an inactive module's Rule without activating it.
   */
  const rulesById = computed((): Map<string, Rule> => {
    const m = new Map<string, Rule>()
    for (const r of allLoadedRules.value) m.set(r.id, r)
    return m
  })

  /**
   * Global Rule-number identity for frontend ambiguity checks. MariaDB's
   * utf8mb4_unicode_ci treats case variants as equal; this mirrors the case
   * folding we can reproduce reliably in the browser. It does not promise full
   * accent-insensitive collation equivalence.
   */
  function globalRuleNumberKey(number: string): string {
    return number.toLowerCase()
  }

  /** Number of loaded modules claiming each global Rule-number key. */
  const ruleNumberCounts = computed((): Map<string, number> => {
    const counts = new Map<string, number>()
    for (const rule of allLoadedRules.value) {
      const key = globalRuleNumberKey(rule.number)
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return counts
  })

  /** Global Rule-number keys that cannot resolve safely because more than one loaded Rule owns them. */
  const ambiguousRuleNumbers = computed(
    (): Set<string> =>
      new Set(
        [...ruleNumberCounts.value.entries()].filter(([, count]) => count > 1).map(([key]) => key),
      ),
  )

  /**
   * O(1) lookup by exact rule.number for unambiguous global numbers. Ambiguous
   * numbers are deliberately absent so bare global references cannot pick an
   * arbitrary winner.
   */
  const rulesByNumber = computed((): Map<string, Rule> => {
    const m = new Map<string, Rule>()
    for (const r of allLoadedRules.value) {
      if (ruleNumberCounts.value.get(globalRuleNumberKey(r.number)) === 1) {
        m.set(r.number, r)
      }
    }
    return m
  })

  /** O(1) global lookup keyed by case-folded Rule number. */
  const rulesByGlobalNumberKey = computed((): Map<string, Rule> => {
    const m = new Map<string, Rule>()
    for (const rule of rulesByNumber.value.values()) {
      m.set(globalRuleNumberKey(rule.number), rule)
    }
    return m
  })

  /** O(1) lookup of active modules by id. */
  const moduleById = computed((): Map<string, Module> => {
    const m = new Map<string, Module>()
    for (const mod of activeModules.value) m.set(mod.id, mod)
    return m
  })

  /** O(1) lookup of system modules by slug — used for `{{L:module-slug:number}}` links. */
  const moduleBySlug = computed((): Map<string, Module> => {
    const m = new Map<string, Module>()
    for (const mod of systemStore.modules) m.set(mod.slug, mod)
    return m
  })

  /** Module-scoped rule lookup over all loaded modules: module_id → (rule.number → rule). */
  const rulesByModuleNumber = computed((): Map<string, Map<string, Rule>> => {
    const m = new Map<string, Map<string, Rule>>()
    for (const [moduleId, rules] of Object.entries(rulesByModule.value)) {
      const inner = new Map<string, Rule>()
      for (const r of rules) inner.set(r.number, r)
      m.set(moduleId, inner)
    }
    return m
  })

  const globalRuleNumbers = computed(
    (): boolean => systemStore.currentSystem?.config?.global_rule_numbers ?? false,
  )

  /**
   * Resolve a rule reference to a rule.
   *
   * A reference may carry its own module-slug prefix (`o:O.5.1`, from stored
   * index refs) or receive one from the rendered link context
   * (`{{L:core:3.4}}`). Either resolves in that module in every mode. A bare
   * reference (`{{L:1.2}}`) resolves system-wide when rule numbers are
   * system-wide unique (`global_rule_numbers`), otherwise it resolves in the
   * module that owns the content being rendered.
   */
  function resolveRuleReference(
    number: string,
    opts?: { moduleSlug?: string; moduleId?: string },
  ): Rule | null {
    const parsed = parseRuleReference(number)
    const moduleSlug = parsed.moduleSlug ?? opts?.moduleSlug

    if (moduleSlug) {
      const mod = moduleBySlug.value.get(moduleSlug)
      if (!mod) return null
      return rulesByModuleNumber.value.get(mod.id)?.get(parsed.number) ?? null
    }

    if (globalRuleNumbers.value) {
      return rulesByGlobalNumberKey.value.get(globalRuleNumberKey(parsed.number)) ?? null
    }

    const moduleId = opts?.moduleId
    if (!moduleId) return null
    return rulesByModuleNumber.value.get(moduleId)?.get(parsed.number) ?? null
  }

  function moduleState(moduleId: string): RuleLinkState {
    return activeModules.value.some((m) => m.id === moduleId) ? 'active' : 'inactive'
  }

  /**
   * Classify a rendered Rule link. An inactive Rule belongs to a readable but
   * unselected module and remains clickable; an unavailable Rule does not
   * resolve, and an error means a readable module's rules failed to load so the
   * target cannot be known.
   */
  function ruleReferenceState(ref: string, opts?: RuleLinkContext): RuleLinkState {
    const range = parseRuleRange(ref)
    const endpoints = range ? [range.from, range.to] : [ref]
    const states = endpoints.map((endpoint): RuleLinkState => {
      const parsed = parseRuleReference(endpoint)
      const moduleSlug = parsed.moduleSlug ?? opts?.moduleSlug

      if (moduleSlug) {
        const mod = moduleBySlug.value.get(moduleSlug)
        if (!mod) return 'unavailable'
        const rule = rulesByModuleNumber.value.get(mod.id)?.get(parsed.number)
        if (rule) return moduleState(rule.module_id)
        return hasRuleLoadFailure(mod.id) ? 'error' : 'unavailable'
      }

      if (globalRuleNumbers.value) {
        const key = globalRuleNumberKey(parsed.number)
        if (ambiguousRuleNumbers.value.has(key)) return 'ambiguous'
        const rule = rulesByGlobalNumberKey.value.get(key)
        if (rule) return moduleState(rule.module_id)
        const anyFailure = readableModules.value.some((m) => hasRuleLoadFailure(m.id))
        return anyFailure ? 'error' : 'unavailable'
      }

      const moduleId = opts?.moduleId
      if (!moduleId) return 'unavailable'
      const rule = rulesByModuleNumber.value.get(moduleId)?.get(parsed.number)
      if (rule) return moduleState(rule.module_id)
      return hasRuleLoadFailure(moduleId) ? 'error' : 'unavailable'
    })

    if (states.includes('error')) return 'error'
    if (states.includes('unavailable')) return 'unavailable'
    if (states.includes('ambiguous')) return 'ambiguous'
    if (range) {
      const from = resolveRuleReference(range.from, opts)
      const to = resolveRuleReference(range.to, opts)
      if (!from || !to || from.module_id !== to.module_id) return 'unavailable'
    }
    return states.every((state) => state === 'inactive') ? 'inactive' : 'active'
  }

  function hasSingleRuleReference(ref: string, moduleId: string): boolean {
    const parsed = parseRuleReference(ref)

    if (parsed.moduleSlug) {
      const mod = moduleBySlug.value.get(parsed.moduleSlug)
      if (!mod) return false
      return rulesByModuleNumber.value.get(mod.id)?.has(parsed.number) ?? false
    }

    if (globalRuleNumbers.value) {
      return rulesByGlobalNumberKey.value.has(globalRuleNumberKey(parsed.number))
    }

    return rulesByModuleNumber.value.get(moduleId)?.has(parsed.number) ?? false
  }

  /**
   * Whether the given rule reference resolves for the given entry's module.
   * Module prefixes are honoured on each endpoint of a range. A bare number
   * must match a rule in the entry's module (or system-wide when
   * `global_rule_numbers`).
   */
  function hasRuleReference(ref: string, moduleId: string): boolean {
    const range = parseRuleRange(ref)
    if (range) {
      return (
        hasSingleRuleReference(range.from, moduleId) && hasSingleRuleReference(range.to, moduleId)
      )
    }
    return hasSingleRuleReference(ref, moduleId)
  }

  /** Pre-sorted children lookup: parent_id (or null for roots) → Rule[] */
  const childrenMap = computed((): Map<string | null, Rule[]> => {
    const m = new Map<string | null, Rule[]>()
    for (const r of allLoadedRules.value) {
      const key = r.parent_id
      const bucket = m.get(key)
      if (bucket) {
        bucket.push(r)
      } else {
        m.set(key, [r])
      }
    }
    for (const bucket of m.values()) {
      bucket.sort((a, b) => a.sort_order - b.sort_order)
    }
    return m
  })

  /** Map of rule_id → depth (roots = 0). Computed via depth-first traversal over childrenMap. */
  const ruleDepths: ComputedRef<Map<string, number>> = computed((): Map<string, number> => {
    const depths = new Map<string, number>()
    const children = childrenMap.value

    function assignDepths(rules: Rule[], depth: number): void {
      for (const rule of rules) {
        depths.set(rule.id, depth)
        const ruleChildren = children.get(rule.id)
        if (ruleChildren) assignDepths(ruleChildren, depth + 1)
      }
    }
    assignDepths(children.get(null) ?? [], 0)

    return depths
  })

  /**
   * All rules for each module in depth-first traversal order.
   * Used for rule range calculations.
   */
  const flattenedRulesByModule = computed((): Map<string, Rule[]> => {
    const result = new Map<string, Rule[]>()
    const children = childrenMap.value

    for (const [moduleId, moduleRules] of Object.entries(rulesByModule.value)) {
      const roots = moduleRules.filter((r) => r.parent_id === null)
      const flattened: Rule[] = []

      function traverse(rules: Rule[]): void {
        for (const rule of rules) {
          flattened.push(rule)
          const ruleChildren = children.get(rule.id)
          if (ruleChildren) traverse(ruleChildren)
        }
      }

      traverse(roots)
      result.set(moduleId, flattened)
    }

    return result
  })

  const allIndexEntries = computed((): IndexEntry[] => {
    const modules: Module[] = []
    const core = coreModule.value
    if (core) modules.push(core)

    const singular = singularModule.value
    if (singular && singular.id !== core?.id) modules.push(singular)

    const seen = new Set<string>()
    const entries: IndexEntry[] = []
    for (const mod of modules) {
      for (const entry of indexEntriesByModule.value[mod.id] ?? []) {
        if (seen.has(entry.id)) continue
        seen.add(entry.id)
        entries.push(entry)
      }
    }
    return entries
  })

  const allGameData = computed((): GameDatum[] =>
    activeModules.value.flatMap((m) => gameDataByModule.value[m.id] ?? []),
  )

  /** Game data from the singular module only — backs the SOP surface (never merged). */
  const singularGameData = computed((): GameDatum[] => {
    const singular = singularModule.value
    return singular ? (gameDataByModule.value[singular.id] ?? []) : []
  })

  /** O(1) lookup by indexEntry.term — includes every entry in the active Index. */
  const indexEntriesByTerm = computed((): Map<string, IndexEntry[]> => {
    const m = new Map<string, IndexEntry[]>()
    for (const e of allIndexEntries.value) {
      const bucket = m.get(e.term)
      if (bucket) {
        bucket.push(e)
      } else {
        m.set(e.term, [e])
      }
    }
    return m
  })

  /** O(1) lookup by indexEntry.id */
  const indexEntriesById = computed((): Map<string, IndexEntry> => {
    const m = new Map<string, IndexEntry>()
    for (const e of allIndexEntries.value) m.set(e.id, e)
    return m
  })

  /** O(1) children lookup: parent_id (or null for roots) → IndexEntry[] */
  const indexEntriesByParent = computed((): Map<string | null, IndexEntry[]> => {
    const m = new Map<string | null, IndexEntry[]>()
    for (const e of allIndexEntries.value) {
      const key = e.parent_id
      const bucket = m.get(key)
      if (bucket) {
        bucket.push(e)
      } else {
        m.set(key, [e])
      }
    }
    return m
  })

  /**
   * Set of index entry IDs that should be shown to the user.
   *
   * An entry is hidden when it has no meaningful content:
   *   – definition is blank
   *   – notes is blank/null
   *   – rule_refs is empty, including broken references
   *   – see_also is empty/null
   *
   * The check cascades upward: a parent that would otherwise be empty is kept
   * visible as long as at least one of its descendants is visible.
   */
  const visibleIndexEntryIds = computed((): Set<string> => {
    const childMap = indexEntriesByParent.value
    const memo = new Map<string, boolean>()

    function hasContent(entry: IndexEntry): boolean {
      // Broken references stay visible as disabled links; hiding them would
      // silently make damaged index content disappear.
      const ruleRefs = entry.relations?.rule_refs ?? []
      const seeAlso = entry.relations?.see_also ?? []
      return !!(entry.definition || entry.notes || ruleRefs.length > 0 || seeAlso.length > 0)
    }

    function isVisible(entry: IndexEntry): boolean {
      const cached = memo.get(entry.id)
      if (cached !== undefined) return cached
      // Set a temporary false to guard against circular parent→child refs (shouldn't exist, but be safe)
      memo.set(entry.id, false)
      const children = childMap.get(entry.id) ?? []
      const result = hasContent(entry) || children.some((c) => isVisible(c))
      memo.set(entry.id, result)
      return result
    }

    const visible = new Set<string>()
    for (const entry of allIndexEntries.value) {
      if (isVisible(entry)) visible.add(entry.id)
    }
    return visible
  })

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  /**
   * Populate the manifest from the device copy without any network request.
   * Returns false when this System has no cached metadata.
   */
  async function loadCachedManifest(
    systemId: string,
    session = sessionFor(systemId),
  ): Promise<boolean> {
    let cached: Awaited<ReturnType<typeof cacheStore.getCachedSystem>>
    try {
      cached = await cacheStore.getCachedSystem(systemId)
    } catch {
      return false
    }
    if (!readerSession.isCurrent(session)) return false
    if (!cached) return false

    const map: Record<string, ManifestEntry> = {}
    for (const module of cached.modules) {
      let entry: ManifestEntry | undefined
      try {
        entry = await cacheStore.getCachedManifest(systemId, module.id)
      } catch {
        entry = undefined
      }
      if (!readerSession.isCurrent(session)) return false
      if (entry) map[module.id] = entry
    }
    if (!readerSession.isCurrent(session)) return false
    manifestByModule.value = map
    manifestLoadFailed.value = false
    return true
  }

  /**
   * Detect which Modules already have a Live copy on this device. Reading a
   * saved copy is independent of the current account's Live permission.
   */
  async function loadCachedLiveAvailability(
    systemId: string,
    session = sessionFor(systemId),
  ): Promise<void> {
    const moduleIds = await Promise.all(
      systemStore.modules.map(async (module) => {
        const cached = await readCachedSource<Rule>(systemId, module.id, 'draft', 'rules')
        return cached ? module.id : null
      }),
    )
    if (!readerSession.isCurrent(session)) return
    cachedLiveModuleIds.value = new Set(moduleIds.filter((id): id is string => id !== null))
  }

  /**
   * Restore the last source explicitly selected for this System on this device.
   * With no saved preference, prefer Released when both sources are cached and
   * use the only cached source otherwise. The initial choice is persisted so a
   * later cold start restores the same source.
   */
  function initializeSourceMode(): void {
    const systemId = systemStore.currentSystem?.id ?? null
    if (!systemId) return

    const saved = readerContextStore.sourceMode(systemId)
    if (saved) {
      viewMode.value = saved
      return
    }

    const hasDraft = draftSourceAvailable.value
    const hasRelease = releaseSourceAvailable.value
    const hasCachedCopy =
      cachedLiveModuleIds.value.size > 0 ||
      Object.values(manifestByModule.value).some((entry) => entry?.content != null)

    let mode: ContentMode = 'draft'
    if (hasDraft && hasRelease) mode = hasCachedCopy ? 'release' : 'draft'
    else if (hasRelease) mode = 'release'
    else if (hasDraft) mode = 'draft'

    viewMode.value = mode
    readerContextStore.setSourceMode(systemId, mode)
  }

  /**
   * Fetch the versioned manifest for the given system and store entries keyed
   * by module_id.  Always called on system entry so the manifest is ready
   * before any content fetches.
   */
  async function fetchManifest(systemId: string, session = sessionFor(systemId)): Promise<void> {
    const stale = (): boolean => !readerSession.isCurrent(session)
    try {
      if (readOnly.value) {
        await loadCachedManifest(systemId, session)
        if (stale()) return
        manifestLoadFailed.value = false
        return
      }

      // The backend returns { data: { system_id, name, modules: ManifestEntry[] } }
      // `useApi()` returns `res.data` as `result.data`, so modules live at
      // result.data.data.modules.
      const result = await get<
        ApiResource<{ system_id: string; name?: string; modules?: ManifestEntry[] }>
      >(`/systems/${systemId}/manifest`, { signal: session.signal })
      if (stale()) return
      if (!result.ok) {
        manifestLoadFailed.value = true
        return
      }

      const map: Record<string, ManifestEntry> = {}
      // Support two response shapes used in tests and different backends:
      //  - { data: { modules: ManifestEntry[] } }
      //  - { data: [ ManifestEntry, ... ] }
      const payload = result.data?.data
      const modules: ManifestEntry[] = Array.isArray(payload) ? payload : (payload?.modules ?? [])
      for (const entry of modules) {
        map[entry.module_id] = entry
      }

      // A Module the server no longer lets this account read must keep using
      // its cached manifest. Otherwise a denied account could pull a newer
      // snapshot from manifest URLs it is no longer entitled to fetch.
      for (const module of systemStore.modules) {
        if (!systemStore.isDeviceOnlyModule(module.id)) continue
        let cached: ManifestEntry | undefined
        try {
          cached = await cacheStore.getCachedManifest(systemId, module.id)
        } catch {
          cached = undefined
        }
        if (stale()) return
        if (cached) map[module.id] = cached
        else delete map[module.id]
      }

      if (stale()) return
      manifestByModule.value = map
      manifestLoadFailed.value = false
    } catch (error) {
      if (isCancellation(error) || stale()) return
      if (readerSession.isCurrent(session)) manifestLoadFailed.value = true
    }
  }

  /**
   * Released Modules the current account may read and therefore may refresh.
   * Inactive Modules are included; Modules whose release the current account
   * cannot read are left to the existing device copy.
   */
  function releasedCacheTargets(): CacheTarget[] {
    const targets: CacheTarget[] = []
    for (const module of systemStore.modules) {
      if (!canFetchReleased(module.id)) continue
      const entry = manifestByModule.value[module.id]
      if (entry?.content != null && entry.version_id != null) {
        targets.push({
          moduleId: module.id,
          versionId: entry.version_id,
          revision: entry.revision,
        })
      }
    }
    return targets
  }

  /**
   * Every Module whose Live content this account may read, including inactive
   * Modules. Live access is independent of the Released device-only marker: a
   * server Module that still grants `content.view_live` may be refreshed even
   * when its Released copy is device-only.
   */
  function liveReadableModules(): Module[] {
    return systemStore.modules.filter((module) => canViewLive(module.id))
  }

  /**
   * Read one cached content kind for a source without letting a cache failure
   * break the reader. The cache store keeps Live and Released records separate;
   * callers only name the source they want.
   */
  async function readCachedSource<T>(
    systemId: string,
    moduleId: string,
    source: ContentMode,
    kind: ContentKind,
  ): Promise<CachedSourceContent<T> | null> {
    try {
      return (await cacheStore.getCachedSourceContent<T>(systemId, moduleId, source, kind)) ?? null
    } catch {
      return null
    }
  }

  /**
   * Refresh the device's Live copies for every Module this account may read.
   * The refresh never touches Released records.
   */
  async function syncLiveCache(
    systemId: string,
    session: ReaderSessionHandle,
  ): Promise<LiveCacheOutcome> {
    const moduleIds = liveReadableModules().map((module) => module.id)
    if (moduleIds.length === 0) return 'no-content'
    return cacheStore.syncLiveSystem(systemId, moduleIds, session.signal)
  }

  /**
   * Adopt refreshed Live copies in place when Draft is the selected source.
   * Released readers keep their displayed source; the refreshed Live records
   * are read when Draft is next selected. A partial refresh only adopts the
   * Modules that produced a copy and never clears an existing failure.
   */
  async function reloadLiveContent(
    systemId: string,
    session: ReaderSessionHandle,
    partial = false,
  ): Promise<void> {
    if (readOnly.value || effectiveViewMode.value !== 'draft') return

    const modules = liveReadableModules()
    await Promise.allSettled(
      modules.map(async (module) => {
        const [rules, indexEntries, gameData] = await Promise.all([
          readCachedSource<Rule>(systemId, module.id, 'draft', 'rules'),
          readCachedSource<IndexEntry>(systemId, module.id, 'draft', 'index'),
          readCachedSource<GameDatum>(systemId, module.id, 'draft', 'game-data'),
        ])
        if (!readerSession.isCurrent(session) || !canReadLive(module.id)) return
        if (effectiveViewMode.value !== 'draft') return

        if (rules) rulesByModule.value[module.id] = normalizeRules(rules.items)
        if (indexEntries) {
          indexEntriesByModule.value[module.id] = normalizeIndexEntries(indexEntries.items)
        }
        if (gameData) gameDataByModule.value[module.id] = normalizeGameData(gameData.items)
        if (partial) return
        if (rules) clearLoadFailure(module.id, 'rules')
        if (indexEntries) clearLoadFailure(module.id, 'index')
        if (gameData) clearLoadFailure(module.id, 'game-data')
      }),
    )
  }

  /**
   * Keep this system's device-local Released copy up to date. Only a signed-in
   * online reader refreshes it; a local reader never requests new content. A
   * failure is surfaced while leaving any older copy untouched.
   *
   * Returns the cache outcome so the caller can decide whether the in-memory
   * reader may adopt the refreshed copy. A failed or skipped refresh returns
   * `null`, keeping the currently displayed content in place.
   */
  async function syncOfflineCopy(
    systemId: string,
    session = sessionFor(systemId),
  ): Promise<CacheSyncOutcome | null> {
    if (readOnly.value || !readerSession.isCurrent(session)) return null

    readerSession.syncing = true
    try {
      const [outcome, liveOutcome] = await Promise.all([
        cacheStore.syncSystem(systemId, releasedCacheTargets(), session.signal),
        syncLiveCache(systemId, session).catch((error: unknown): LiveCacheOutcome => {
          if (isCancellation(error) || session.signal.aborted) return 'request-failed'
          throw error
        }),
      ])
      if (!readerSession.isCurrent(session)) return null

      const releasedFailed = outcome === 'request-failed'
      const livePartial = liveOutcome === 'partial'
      const liveFailed = liveOutcome === 'request-failed' || livePartial
      if (releasedFailed || liveFailed) {
        readerSession.syncError = livePartial
          ? 'Some Modules could not be updated. Any copy already on this device is still available.'
          : 'Could not update the offline copy. Any copy already on this device is still available.'
      } else {
        readerSession.syncError = null
      }

      if (!releasedFailed && !liveFailed && !manifestLoadFailed.value) {
        readerSession.stale = false
      }
      if (liveOutcome === 'pinned' || liveOutcome === 'partial') {
        await loadCachedLiveAvailability(systemId, session)
        if (!readerSession.isCurrent(session)) return null
        // A Live-only System needs its own registry entry so it can be opened
        // from the cached-systems screen after a cold restart.
        if ('recordLiveSystemCopy' in cacheStore && systemStore.currentSystem) {
          await cacheStore.recordLiveSystemCopy(
            systemId,
            systemStore.currentSystem,
            systemStore.modules,
            [...cachedLiveModuleIds.value],
          )
          if (!readerSession.isCurrent(session)) return null
        }
        await reloadLiveContent(systemId, session, livePartial)
      }
      if (!readerSession.isCurrent(session)) return null
      return releasedFailed ? null : outcome
    } catch (error) {
      if (!readerSession.isCurrent(session) || isCancellation(error)) return null
      const detail = error instanceof Error ? error.message : ''
      readerSession.syncError = detail
        ? `${detail} Any copy already on this device is still available.`
        : 'Could not update the offline copy. Any copy already on this device is still available.'
      return null
    } finally {
      // Only the active session owns the progress state.
      if (readerSession.isCurrent(session)) readerSession.syncing = false
    }
  }

  function clearOfflineSyncError(): void {
    readerSession.syncError = null
    readerSession.stale = false
  }

  /** True while an existing device copy is being shown before a refresh lands. */
  function markDeviceCopyStale(): void {
    if (!readOnly.value) readerSession.stale = true
  }

  /** Whether any content map already holds loaded Rules. */
  function hasLoadedContent(): boolean {
    return (
      Object.keys(rulesByModule.value).length > 0 ||
      Object.keys(indexEntriesByModule.value).length > 0 ||
      Object.keys(gameDataByModule.value).length > 0
    )
  }

  /**
   * Load a System from the device copy immediately: System/Module metadata,
   * cached manifests, and every readable Module's cached content. It performs
   * no network requests, so the reader can render before an online refresh.
   */
  async function loadDeviceCopy(
    systemId: string,
    session = sessionFor(systemId),
  ): Promise<boolean> {
    const hydrated = await systemStore.hydrateCachedSystem(systemId, session)
    if (!hydrated || !readerSession.isCurrent(session)) return false

    await loadCachedManifest(systemId, session)
    if (!readerSession.isCurrent(session)) return false

    await loadCachedLiveAvailability(systemId, session)
    if (!readerSession.isCurrent(session)) return false

    // Restore the device's last selected source. A later server response cannot
    // silently switch it; only an explicit source change may do that.
    liveSessionActive.value = false
    initializeSourceMode()
    if (!readerSession.isCurrent(session)) return false

    await loadMissingModules(systemId, readableModules.value, { session })
    return readerSession.isCurrent(session)
  }

  /**
   * Adopt a refreshed device copy into the reader. Only Released content is
   * re-read, so a Live/Draft session and its open editor are untouched. The
   * refreshed cache is authoritative; updates replace same-id entities in
   * place, keeping an open Rule resolvable wherever the new snapshot still
   * contains it.
   */
  async function reloadReleasedContent(
    systemId: string,
    session = sessionFor(systemId),
  ): Promise<void> {
    if (readOnly.value || !readerSession.isCurrent(session)) return

    const modules = readableModules.value.filter((module) => !usesLiveContent(module.id))
    await Promise.allSettled([
      ...modules.map((module) => fetchRules(systemId, module.id, { session })),
      ...modules.map((module) => fetchIndexEntries(systemId, module.id, { session })),
      ...modules.map((module) => fetchGameData(systemId, module.id, { session })),
    ])
  }

  /**
   * Fetch a JSON collection from an absolute URL using the authenticated axios
   * instance. Cookies and XSRF token are sent automatically. Throws on fetch
   * failure so the caller can report it instead of treating the content as
   * merely unavailable.
   */
  async function fetchAuthenticatedCollection<T>(
    url: string,
    session: ReaderSessionHandle,
  ): Promise<T[] | null> {
    const json = await request<T[]>({ method: 'GET', url, signal: session.signal })
    return Array.isArray(json) ? json : null
  }

  async function fetchRules(
    systemId: string,
    moduleId: string,
    options: LoadOptions = {},
  ): Promise<void> {
    const session = options.session ?? sessionFor(systemId)
    const maps = options.maps ?? activeMaps()
    const source = effectiveViewMode.value
    const stale = (): boolean =>
      !readerSession.isCurrent(session) || source !== effectiveViewMode.value

    if (!canReadInCurrentMode(moduleId)) return

    try {
      // Live content is local-first too: an existing device copy renders
      // without waiting for the network, and only the background Live refresh
      // replaces it. It is never served from, or written over, Released records.
      if (source === 'draft' && usesLiveContent(moduleId)) {
        const cached = await readCachedSource<Rule>(systemId, moduleId, 'draft', 'rules')
        if (stale() || !usesLiveContent(moduleId)) return
        if (cached) {
          maps.rules[moduleId] = normalizeRules(cached.items)
          clearLoadFailure(moduleId, 'rules')
          return
        }

        // A saved copy is missing. A network fetch is allowed only while the
        // server grants Live access; otherwise report the missing source rather
        // than serving Released or downloading without permission.
        if (readOnly.value || !canViewLive(moduleId)) {
          recordLoadFailure(moduleId, 'rules')
          return
        }

        const result = await get<ApiCollection<Rule>>(
          `/systems/${systemId}/modules/${moduleId}/rules`,
          { signal: session.signal },
        )
        if (stale() || readOnly.value || !usesLiveContent(moduleId)) return
        if (result.ok) {
          maps.rules[moduleId] = normalizeRules(result.data.data)
          clearLoadFailure(moduleId, 'rules')
        } else {
          recordLoadFailure(moduleId, 'rules')
        }
        return
      }

      // A device-only Module may never be fetched from the server. Its cached
      // Released copy is complete or it reports a load failure; it never blocks
      // local-first rendering.
      if (systemStore.isDeviceOnlyModule(moduleId)) {
        const cached = await readCachedSource<Rule>(systemId, moduleId, 'release', 'rules')
        if (stale()) return
        const entry = manifestByModule.value[moduleId]
        if (cached && cached.versionId === entry?.version_id) {
          maps.rules[moduleId] = normalizeRules(cached.items)
          clearLoadFailure(moduleId, 'rules')
        } else {
          recordLoadFailure(moduleId, 'rules')
        }
        return
      }

      if (readOnly.value) {
        const cached = await readCachedSource<Rule>(systemId, moduleId, 'release', 'rules')
        if (stale()) return
        if (cached) {
          maps.rules[moduleId] = normalizeRules(cached.items)
          clearLoadFailure(moduleId, 'rules')
        } else {
          // The Module is readable on this device but its copy is missing or
          // incomplete. Report that as a load failure instead of pretending the
          // Rule does not exist.
          recordLoadFailure(moduleId, 'rules')
        }
        return
      }

      if (canViewReleased(moduleId)) {
        const manifestEntry = manifestByModule.value[moduleId]
        if (!manifestEntry?.content) {
          if (systemStore.isDeviceOnlyModule(moduleId)) recordLoadFailure(moduleId, 'rules')
          else clearLoadFailure(moduleId, 'rules')
          return
        }
        const cached = await readCachedSource<Rule>(systemId, moduleId, 'release', 'rules')
        if (stale()) return
        if (cached && cached.versionId === manifestEntry.version_id) {
          maps.rules[moduleId] = normalizeRules(cached.items)
          clearLoadFailure(moduleId, 'rules')
          return
        }
        const data = await fetchAuthenticatedCollection<Rule>(manifestEntry.content.rules, session)
        if (stale()) return
        if (data !== null) {
          maps.rules[moduleId] = normalizeRules(data)
          clearLoadFailure(moduleId, 'rules')
        } else {
          recordLoadFailure(moduleId, 'rules')
        }
      }
    } catch (error) {
      if (!stale() && !isCancellation(error)) recordLoadFailure(moduleId, 'rules')
    }
  }

  async function updateRule(
    systemId: string,
    rule: Rule,
    data: UpdateRuleRequest,
  ): Promise<ApiResult<Rule>> {
    if (readOnly.value || !canViewLive(rule.module_id)) {
      return { ok: false, errors: { form: 'Sign in and reconnect to save changes.' } }
    }

    const result = await put<ApiResource<Rule>, UpdateRuleRequest>(
      `/systems/${systemId}/modules/${rule.module_id}/rules/${rule.id}`,
      data,
    )

    if (result.ok) {
      const stored = markRaw({
        ...result.data.data,
        content: result.data.data.content.split('<br>').join('\n'),
      })
      // Only replace the displayed rule when this module is currently served
      // from the live source. In release mode a live edit must not leak into
      // the released snapshot shown to the reader.
      if (usesLiveContent(rule.module_id)) {
        const list = rulesByModule.value[rule.module_id] ?? []
        const idx = list.indexOf(rulesById.value.get(rule.id)!)
        if (idx !== -1) list[idx] = stored
      }
      return { ok: true, data: stored }
    }

    return result
  }

  async function updateIndexEntry(
    systemId: string,
    entry: IndexEntry,
    data: UpdateIndexEntryRequest,
  ): Promise<ApiResult<IndexEntry>> {
    if (readOnly.value || !canViewLive(entry.module_id)) {
      return {
        ok: false,
        errors: { form: 'Sign in and reconnect to edit this content.' },
      }
    }

    const result = await put<ApiResource<IndexEntry>, UpdateIndexEntryRequest>(
      `/systems/${systemId}/modules/${entry.module_id}/index-entries/${entry.id}`,
      data,
    )

    if (result.ok) {
      const list = indexEntriesByModule.value[entry.module_id] ?? []
      const idx = list.indexOf(indexEntriesById.value.get(entry.id)!)
      if (idx !== -1) list[idx] = markRaw(result.data.data)
      return { ok: true, data: result.data.data }
    }

    return result
  }

  async function fetchIndexEntries(
    systemId: string,
    moduleId: string,
    options: LoadOptions = {},
  ): Promise<void> {
    const session = options.session ?? sessionFor(systemId)
    const maps = options.maps ?? activeMaps()
    const source = effectiveViewMode.value
    const stale = (): boolean =>
      !readerSession.isCurrent(session) || source !== effectiveViewMode.value

    if (!canReadInCurrentMode(moduleId)) return

    try {
      if (source === 'draft' && usesLiveContent(moduleId)) {
        const cached = await readCachedSource<IndexEntry>(systemId, moduleId, 'draft', 'index')
        if (stale() || !usesLiveContent(moduleId)) return
        if (cached) {
          maps.index[moduleId] = normalizeIndexEntries(cached.items)
          clearLoadFailure(moduleId, 'index')
          return
        }

        if (readOnly.value || !canViewLive(moduleId)) {
          recordLoadFailure(moduleId, 'index')
          return
        }

        const result = await get<ApiCollection<IndexEntry>>(
          `/systems/${systemId}/modules/${moduleId}/index-entries`,
          { signal: session.signal },
        )
        if (stale() || readOnly.value || !usesLiveContent(moduleId)) return
        if (result.ok) {
          maps.index[moduleId] = result.data.data.map((e) => markRaw(e))
          clearLoadFailure(moduleId, 'index')
        } else {
          recordLoadFailure(moduleId, 'index')
        }
        return
      }

      if (systemStore.isDeviceOnlyModule(moduleId)) {
        const cached = await readCachedSource<IndexEntry>(systemId, moduleId, 'release', 'index')
        if (stale()) return
        const entry = manifestByModule.value[moduleId]
        if (cached && cached.versionId === entry?.version_id) {
          maps.index[moduleId] = normalizeIndexEntries(cached.items)
          clearLoadFailure(moduleId, 'index')
        } else {
          recordLoadFailure(moduleId, 'index')
        }
        return
      }

      if (readOnly.value) {
        const cached = await readCachedSource<IndexEntry>(systemId, moduleId, 'release', 'index')
        if (stale()) return
        if (cached) {
          maps.index[moduleId] = normalizeIndexEntries(cached.items)
          clearLoadFailure(moduleId, 'index')
        } else {
          recordLoadFailure(moduleId, 'index')
        }
        return
      }

      if (canViewReleased(moduleId)) {
        const manifestEntry = manifestByModule.value[moduleId]
        if (!manifestEntry?.content) {
          if (systemStore.isDeviceOnlyModule(moduleId)) recordLoadFailure(moduleId, 'index')
          else clearLoadFailure(moduleId, 'index')
          return
        }
        const cached = await readCachedSource<IndexEntry>(systemId, moduleId, 'release', 'index')
        if (stale()) return
        if (cached && cached.versionId === manifestEntry.version_id) {
          maps.index[moduleId] = normalizeIndexEntries(cached.items)
          clearLoadFailure(moduleId, 'index')
          return
        }
        const data = await fetchAuthenticatedCollection<IndexEntry>(
          manifestEntry.content.index,
          session,
        )
        if (stale()) return
        if (data !== null) {
          maps.index[moduleId] = normalizeIndexEntries(data)
          clearLoadFailure(moduleId, 'index')
        } else {
          recordLoadFailure(moduleId, 'index')
        }
      }
    } catch (error) {
      if (!stale() && !isCancellation(error)) recordLoadFailure(moduleId, 'index')
    }
  }

  async function fetchGameData(
    systemId: string,
    moduleId: string,
    options: LoadOptions = {},
  ): Promise<void> {
    const session = options.session ?? sessionFor(systemId)
    const maps = options.maps ?? activeMaps()
    const source = effectiveViewMode.value
    const stale = (): boolean =>
      !readerSession.isCurrent(session) || source !== effectiveViewMode.value

    if (!canReadInCurrentMode(moduleId)) return

    try {
      if (source === 'draft' && usesLiveContent(moduleId)) {
        const cached = await readCachedSource<GameDatum>(systemId, moduleId, 'draft', 'game-data')
        if (stale() || !usesLiveContent(moduleId)) return
        if (cached) {
          maps.gameData[moduleId] = normalizeGameData(cached.items)
          clearLoadFailure(moduleId, 'game-data')
          return
        }

        if (readOnly.value || !canViewLive(moduleId)) {
          recordLoadFailure(moduleId, 'game-data')
          return
        }

        const result = await get<ApiCollection<GameDatum>>(
          `/systems/${systemId}/modules/${moduleId}/game-data`,
          { signal: session.signal },
        )
        if (stale() || readOnly.value || !usesLiveContent(moduleId)) return
        if (result.ok) {
          maps.gameData[moduleId] = result.data.data.map((d) => markRaw(d))
          clearLoadFailure(moduleId, 'game-data')
        } else {
          recordLoadFailure(moduleId, 'game-data')
        }
        return
      }

      if (systemStore.isDeviceOnlyModule(moduleId)) {
        const cached = await readCachedSource<GameDatum>(systemId, moduleId, 'release', 'game-data')
        if (stale()) return
        const entry = manifestByModule.value[moduleId]
        if (cached && cached.versionId === entry?.version_id) {
          maps.gameData[moduleId] = normalizeGameData(cached.items)
          clearLoadFailure(moduleId, 'game-data')
        } else {
          recordLoadFailure(moduleId, 'game-data')
        }
        return
      }

      if (readOnly.value) {
        const cached = await readCachedSource<GameDatum>(systemId, moduleId, 'release', 'game-data')
        if (stale()) return
        if (cached) {
          maps.gameData[moduleId] = normalizeGameData(cached.items)
          clearLoadFailure(moduleId, 'game-data')
        } else {
          recordLoadFailure(moduleId, 'game-data')
        }
        return
      }

      if (canViewReleased(moduleId)) {
        const manifestEntry = manifestByModule.value[moduleId]
        if (!manifestEntry?.content) {
          if (systemStore.isDeviceOnlyModule(moduleId)) recordLoadFailure(moduleId, 'game-data')
          else clearLoadFailure(moduleId, 'game-data')
          return
        }
        const cached = await readCachedSource<GameDatum>(systemId, moduleId, 'release', 'game-data')
        if (stale()) return
        if (cached && cached.versionId === manifestEntry.version_id) {
          maps.gameData[moduleId] = normalizeGameData(cached.items)
          clearLoadFailure(moduleId, 'game-data')
          return
        }
        const data = await fetchAuthenticatedCollection<GameDatum>(
          manifestEntry.content['game-data'],
          session,
        )
        if (stale()) return
        if (data !== null) {
          maps.gameData[moduleId] = normalizeGameData(data)
          clearLoadFailure(moduleId, 'game-data')
        } else {
          recordLoadFailure(moduleId, 'game-data')
        }
      }
    } catch (error) {
      if (!stale() && !isCancellation(error)) recordLoadFailure(moduleId, 'game-data')
    }
  }

  /**
   * Fetch every missing content kind for readable modules. A Module can have
   * rules loaded while its Index or game data is still missing or failed, so
   * each kind is tracked and retried independently.
   */
  async function fetchMissingModules(systemId: string, modules: Module[]): Promise<Module[]> {
    return loadMissingModules(systemId, modules)
  }

  /**
   * Load every missing content kind for readable Modules into the given maps.
   * A Module can have rules loaded while its Index or game data is still
   * missing or failed, so each kind is tracked and retried independently. The
   * source switch uses a staging map so the active reader is replaced at once.
   */
  async function loadMissingModules(
    systemId: string,
    modules: Module[],
    options: LoadOptions = {},
  ): Promise<Module[]> {
    const maps = options.maps ?? activeMaps()
    const readable = modules.filter((m) => canReadInCurrentMode(m.id))
    const needRules = readable.filter((m) => !(m.id in maps.rules))
    const needIndex = readable.filter((m) => !(m.id in maps.index))
    const needGameData = readable.filter((m) => !(m.id in maps.gameData))
    const toLoadIds = new Set([
      ...needRules.map((m) => m.id),
      ...needIndex.map((m) => m.id),
      ...needGameData.map((m) => m.id),
    ])
    const toLoad = readable.filter((m) => toLoadIds.has(m.id))
    if (toLoad.length === 0) return []

    await Promise.allSettled([
      ...needRules.map((m) => fetchRules(systemId, m.id, options)),
      ...needIndex.map((m) => fetchIndexEntries(systemId, m.id, options)),
      ...needGameData.map((m) => fetchGameData(systemId, m.id, options)),
    ])
    return toLoad
  }

  // ---------------------------------------------------------------------------
  // Delete / lint
  // ---------------------------------------------------------------------------

  /**
   * Delete the rule, reparenting direct children (default) or removing the
   * whole subtree when `mode` is `recursive`.
   */
  async function deleteRule(
    systemId: string,
    rule: Rule,
    mode: RuleDeletionMode,
  ): Promise<ApiResult<void>> {
    if (readOnly.value || !canViewLive(rule.module_id)) {
      return {
        ok: false,
        errors: { form: 'Sign in and reconnect to delete this content.' },
      }
    }

    const result = await del<void, { mode: RuleDeletionMode }>(
      `/systems/${systemId}/modules/${rule.module_id}/rules/${rule.id}`,
      { mode },
    )

    if (result.ok) {
      const list = rulesByModule.value[rule.module_id] ?? []
      const removedIds = mode === 'recursive' ? descendantIds(rule.id) : new Set([rule.id])

      if (mode === 're_parent') {
        for (const child of childrenMap.value.get(rule.id) ?? []) {
          child.parent_id = rule.parent_id
        }
      }

      rulesByModule.value[rule.module_id] = list.filter((r) => !removedIds.has(r.id))
    }

    return result
  }

  /**
   * Fetch the system's broken-link lint results.
   */
  async function fetchLint(systemId: string): Promise<ApiResult<BrokenReference[]>> {
    const result = await get<ApiCollection<BrokenReference>>(`/systems/${systemId}/lint`)

    if (result.ok) {
      return { ok: true, data: result.data.data }
    }

    return result
  }

  /**
   * Re-fetch rules, index entries and game data for every readable module.
   * Clears the per-module maps first and bumps the refresh token so any
   * in-flight fetch from a previous mode is discarded on resolution.
   */
  async function refreshContent(systemId: string): Promise<void> {
    // A new session generation aborts any earlier refresh and discards its
    // late responses; there is no separate refresh counter.
    const session = readerSession.begin(systemId)
    clearPerModuleContent()
    contentLoadFailures.value = {}
    const modules = readableModules.value
    await Promise.allSettled([
      ...modules.map((m) => fetchRules(systemId, m.id, { session })),
      ...modules.map((m) => fetchIndexEntries(systemId, m.id, { session })),
      ...modules.map((m) => fetchGameData(systemId, m.id, { session })),
    ])
    if (readerSession.isCurrent(session)) readerSession.markLoaded(session)
  }

  /**
   * Collect the given rule and all of its descendants by id.
   */
  function descendantIds(ruleId: string): Set<string> {
    const ids = new Set<string>([ruleId])
    const queue = [ruleId]
    while (queue.length > 0) {
      const current = queue.shift()!
      for (const child of childrenMap.value.get(current) ?? []) {
        ids.add(child.id)
        queue.push(child.id)
      }
    }
    return ids
  }

  function clearPerModuleContent(): void {
    rulesByModule.value = {}
    indexEntriesByModule.value = {}
    gameDataByModule.value = {}
  }

  function clear(): void {
    clearContentForSystemChange()
  }

  return {
    rulesByModule,
    indexEntriesByModule,
    gameDataByModule,
    manifestByModule,
    viewMode,
    loading,
    selectedModuleId,
    coreModule,
    activeModules,
    beginReaderSession,
    readableModules,
    singularModule,
    flatRootRules,
    globalRuleNumbers,
    permissionsFor,
    canViewLive,
    canViewReleased,
    canFetchReleased,
    usesLiveContent,
    contentModeFor,
    effectiveViewMode,
    liveSessionActive,
    localReader,
    readOnly,
    cachedLiveModuleIds,
    hasCachedLive,
    canReadLive,
    draftSourceAvailable,
    releaseSourceAvailable,
    selectedSourceMissing,
    liveAccessUnverified,
    initializeSourceMode,
    setLocalReader,
    offlineSyncError,
    offlineSyncInProgress,
    deviceCopyStale,
    markDeviceCopyStale,
    hasLoadedContent,
    hasReleasedContent,
    isUnavailable,
    canReadInCurrentMode,
    hasContentLoadFailures,
    hasGameDataLoadFailure,
    isRuleAvailable,
    setViewMode,
    switchViewMode,
    viewSwitching,
    canSwitchView,
    releaseViewEmpty,
    canEditModule,
    allRules,
    allLoadedRules,
    rulesById,
    rulesByNumber,
    moduleById,
    moduleBySlug,
    rulesByModuleNumber,
    resolveRuleReference,
    ruleReferenceState,
    hasRuleReference,
    childrenMap,
    ruleDepths,
    flattenedRulesByModule,
    allIndexEntries,
    indexEntriesByTerm,
    indexEntriesById,
    indexEntriesByParent,
    visibleIndexEntryIds,
    allGameData,
    singularGameData,
    fetchManifest,
    loadCachedManifest,
    loadDeviceCopy,
    reloadReleasedContent,
    fetchRules,
    updateRule,
    updateIndexEntry,
    fetchIndexEntries,
    fetchGameData,
    fetchMissingModules,
    deleteRule,
    fetchLint,
    refreshContent,
    syncOfflineCopy,
    clearOfflineSyncError,
    clear,
  }
})
