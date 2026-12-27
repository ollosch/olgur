import { ref, computed, markRaw, watch } from 'vue'
import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { useOnline } from '@/composables/useOnline'
import { isCancellation, request } from '@/lib/http'
import type { ApiResult } from '@/lib/http'
import { draftCollectionUrl } from '@/lib/contentKinds'
import type { ContentKind } from '@/lib/contentKinds'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import { useReaderContextStore } from '@/stores/readerContext'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useCacheStore } from '@/stores/cacheStore'
import type {
  CacheTarget,
  CacheSyncOutcome,
  CachedSourceContent,
  DraftCacheOutcome,
  UpdateCachedSourceItemsOptions,
} from '@/stores/cacheStore'
import { createContentMutations } from '@/lib/contentMutations'
import { parseFormationRoster } from '@/lib/formationRoster'
import { normalizeTerrainChartPreferences } from '@/lib/terrainChartPreferences'
import { buildRuleTree } from '@/lib/ruleTree'
import type { FormationRoster } from '@/types/formation'
import {
  globalRuleNumberKey,
  resolveRuleReference as resolveRuleReferenceResolution,
  type RuleReferenceLookup,
  type RuleReferenceResolution,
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
  ManifestContent,
  ContentMode,
  ApiCollection,
  ApiResource,
  UpdateRuleRequest,
  UpdateIndexEntryRequest,
  AmendVersionRequest,
  BrokenReference,
  RuleDeletionMode,
  DraftChangeClassification,
  ModuleDraftChange,
} from '@/types/domain'

export type { ContentKind }

/**
 * Released and Draft wire content encodes line breaks as `<br>`; the reader
 * displays newlines. One conversion keeps normalization, edits, and the
 * back-edit comparison from disagreeing about the saved text.
 */
function toDisplayContent(content: string): string {
  return content.split('<br>').join('\n')
}

/** The inverse used when sending edited content back to the API. */
function toWireContent(content: string): string {
  return content.split('\n').join('<br>')
}

/**
 * Normalize released content entities so they are keyed by the original draft
 * entity id rather than the snapshot id. Released snapshots carry both the
 * snapshot `id` and a stable reference (`rule_id` / `index_entry_id` /
 * `game_datum_id`) to the original draft entity, plus a `parent_id` that points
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
      content: toDisplayContent(rule.content),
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

/** Per-Module content maps for whatever source the reader is displaying. */
export interface ContentMaps {
  rules: Record<string, Rule[]>
  index: Record<string, IndexEntry[]>
  gameData: Record<string, GameDatum[]>
}

/** Per-Module, per-kind content-load failures for one source. */
export type ContentLoadFailures = Record<string, Partial<Record<ContentKind, true>>>

export interface LoadOptions {
  /** Where to write loaded content; defaults to the active reader maps. */
  maps?: ContentMaps
  /**
   * The source to read from; defaults to the reader's selected source. A
   * source switch passes its target so the outgoing maps stay active.
   */
  source?: ContentMode
  /** Where to record per-kind failures; defaults to the active reader's map. */
  failures?: ContentLoadFailures
}

/** The Rule identity a source switch keeps open across the switch. */
export interface SourceSwitchRule {
  /** The Rule id in the outgoing source. */
  id: string
  /** Stable Rule number, used only when the target source carries another id. */
  number?: string
  moduleId?: string
}

export interface SourceSwitchOptions {
  /** The open Rule whose identity must survive the switch. */
  openRule?: SourceSwitchRule | null
}

export interface RuleComparisonOptions {
  /** A caller-owned cancellation signal, combined with the reader session's. */
  signal?: AbortSignal
}

/**
 * The active formation roster Game data record and its validated roster.
 *
 * `moduleId` is the state-scoped active module (selected module, or Core when
 * none is selected), which may differ from `datum.module_id` when the Core
 * roster is used as a fallback.
 */
export interface ActiveFormationRoster {
  datum: GameDatum
  moduleId: string
  roster: FormationRoster
}

/** The Released snapshot text and its snapshot id (the amend `entity_id`). */
export interface RuleComparisonReleased {
  snapshotId: string
  content: string
}

/** The current draft Rule Rule and its display text. */
export interface RuleComparisonDraft {
  rule: Rule
  content: string
}

/**
 * The two sources of one Rule, read through the reader session and its cache
 * adapters. A missing Released snapshot yields no comparison at all rather than
 * silently comparing against whatever the reader happens to display.
 */
export interface RuleComparison {
  released: RuleComparisonReleased
  draft: RuleComparisonDraft | null
  expectedRevision: number
}

/** Whether the Released and draft content are identical (trimmed). */
export function isRuleComparisonIdentical(comparison: RuleComparison | null): boolean {
  if (!comparison?.draft) return false
  return comparison.released.content.trim() === comparison.draft.content.trim()
}

/** Combine the reader session signal with an optional caller signal. */
function combineAbortSignals(signals: Array<AbortSignal | undefined>): AbortSignal {
  const active = signals.filter((signal): signal is AbortSignal => signal !== undefined)
  if (active.length === 0) return new AbortController().signal
  if (active.length === 1) return active[0]!

  const controller = new AbortController()
  const abort = (): void => {
    controller.abort()
    for (const signal of active) signal.removeEventListener('abort', abort)
  }
  for (const signal of active) {
    if (signal.aborted) {
      controller.abort()
      break
    }
    signal.addEventListener('abort', abort, { once: true })
  }
  return controller.signal
}

export type SourceSwitchReason =
  | 'switched'
  | 'unchanged'
  | 'unavailable'
  | 'failed'
  | 'busy'
  | 'stale'

export interface SourceSwitchFailure {
  moduleId: string
  kind: ContentKind
}

/**
 * What a source switch delivered. Only `ok` outcomes moved the reader to the
 * requested source; every reason is explicit so callers never have to infer
 * from the displayed source whether navigation is safe.
 */
export interface SourceSwitchOutcome {
  ok: boolean
  reason: SourceSwitchReason
  /** The source the reader shows after the call. */
  mode: ContentMode
  /** The requested Rule translated into the committed source, or null. */
  ruleId: string | null
  /** Per-kind failures the committed target carried. */
  failures: SourceSwitchFailure[]
}

/**
 * Per-kind details for the shared content loader. The loader owns the source
 * precedence; an adapter only names where the kind lives in each source.
 */
export interface ContentKindAdapter<T> {
  /** Cache record kind in the source-aware cache store. */
  readonly kind: ContentKind
  /** Draft endpoint for the kind's collection. */
  draftUrl(systemId: string, moduleId: string): string
  /** Manifest URL for the kind's Released snapshot. */
  manifestUrl(content: ManifestContent): string
  /** Re-key snapshot entities onto stable draft ids and mark them raw. */
  normalize(items: T[]): T[]
  /** Target map for the kind, on the active reader or a staging map. */
  target(maps: ContentMaps): Record<string, T[]>
}

export const contentKindAdapters = {
  rules: {
    kind: 'rules',
    draftUrl: (systemId: string, moduleId: string): string =>
      draftCollectionUrl(systemId, moduleId, 'rules'),
    manifestUrl: (content: ManifestContent): string => content.rules,
    normalize: normalizeRules,
    target: (maps: ContentMaps): Record<string, Rule[]> => maps.rules,
  } satisfies ContentKindAdapter<Rule>,
  index: {
    kind: 'index',
    draftUrl: (systemId: string, moduleId: string): string =>
      draftCollectionUrl(systemId, moduleId, 'index'),
    manifestUrl: (content: ManifestContent): string => content.index,
    normalize: normalizeIndexEntries,
    target: (maps: ContentMaps): Record<string, IndexEntry[]> => maps.index,
  } satisfies ContentKindAdapter<IndexEntry>,
  gameData: {
    kind: 'game-data',
    draftUrl: (systemId: string, moduleId: string): string =>
      draftCollectionUrl(systemId, moduleId, 'game-data'),
    manifestUrl: (content: ManifestContent): string => content['game-data'],
    normalize: normalizeGameData,
    target: (maps: ContentMaps): Record<string, GameDatum[]> => maps.gameData,
  } satisfies ContentKindAdapter<GameDatum>,
}

/** One source-aware content read: saved or network items, or why it failed. */
type SourceRead<T> =
  | { ok: true; items: T[] }
  | { ok: false; reason: 'unavailable' | 'missing' | 'failed' | 'stale' }

export const useContentStore = defineStore('content', () => {
  const { get, put, patch, del, loading } = useApi()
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
  const draftSessionActive = ref(false)
  // A signed-out device reader uses the content sources saved on this device.
  // The view sets this because only it knows the auth state; `offline` is
  // handled alongside.
  const localReader = ref(false)
  // Modules with a Draft copy already stored on this device. Reading a cached
  // copy never requires current server Draft permission; permissions only gate
  // new downloads, updates, and writes.
  const cachedDraftModuleIds = ref<Set<string>>(new Set())

  // Loading, refresh, and cache-sync state belong to the active reader session.
  // An operation from an earlier session can never clear or overwrite it.
  const offlineSyncError = computed((): string | null => readerSession.syncError)
  const offlineSyncInProgress = computed((): boolean => readerSession.syncing)
  // True while the reader is showing an existing device copy whose update has
  // not completed. It lets the UI distinguish a saved copy from fresh content.
  const deviceCopyStale = computed((): boolean => readerSession.stale)
  const viewSwitching = computed((): boolean => readerSession.switching)

  function activeMaps(): ContentMaps {
    return {
      rules: rulesByModule.value,
      index: indexEntriesByModule.value,
      gameData: gameDataByModule.value,
    }
  }

  const contentLoadFailures = ref<Record<string, Partial<Record<ContentKind, true>>>>({})
  const manifestLoadFailed = ref(false)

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
    cachedDraftModuleIds.value = new Set()
    viewMode.value = 'draft'
    draftSessionActive.value = false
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
        hiddenTopics: membership.config?.sop?.hidden_topics ?? [],
        terrainChart: normalizeTerrainChartPreferences(membership.config?.terrain_chart),
      }
      readerContextStore.beginSession(systemId, context)
      if (!readerContextStore.hasSavedContext(systemId)) {
        readerContextStore.remember(systemId, context)
      } else {
        readerContextStore.setHiddenTopics(systemId, context.hiddenTopics)
        readerContextStore.setTerrainChart(systemId, context.terrainChart)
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
   * The current user's permission map for the given module, as supplied by the
   * API. Falls back to null when the module (or its permissions) are unknown.
   */
  function permissionsFor(moduleId: string): ModulePermissions | null {
    return systemStore.modules.find((m) => m.id === moduleId)?.permissions ?? null
  }

  /**
   * Whether the API permission map grants Draft reading for this Module.
   */
  function canViewDraft(moduleId: string): boolean {
    return permissionsFor(moduleId)?.['content.view_draft'] ?? false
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

  /** Whether this Module has a Draft copy stored on the device. */
  function hasCachedDraft(moduleId: string): boolean {
    return cachedDraftModuleIds.value.has(moduleId)
  }

  /**
   * Whether this Module's Draft source is readable. A saved copy stays readable
   * without server permission; an open in-memory Draft session also survives a
   * temporary disconnect. Server permission merely enables a new download.
   */
  function canReadDraft(moduleId: string): boolean {
    if (localReader.value) return hasCachedDraft(moduleId)
    if (offline.value) {
      return hasCachedDraft(moduleId) || (draftSessionActive.value && canViewDraft(moduleId))
    }
    return canViewDraft(moduleId) || hasCachedDraft(moduleId)
  }

  /**
   * Whether this module's content is currently served from the draft source
   * (as opposed to a released snapshot). This is the per-Module read authoring
   * gates use; it follows the displayed source, not the private selection.
   */
  function usesDraftContent(moduleId: string): boolean {
    return effectiveViewMode.value === 'draft' && canReadDraft(moduleId)
  }

  /** The source a module's content is currently served from. */
  function contentModeFor(moduleId: string): ContentMode {
    return usesDraftContent(moduleId) ? 'draft' : 'release'
  }

  /**
   * Whether this module has a released snapshot available to read.
   */
  function hasReleasedContent(moduleId: string): boolean {
    const entry = manifestByModule.value[moduleId]
    return entry?.content != null && entry.version_id != null
  }

  function isUnavailable(moduleId: string): boolean {
    return !canReadDraft(moduleId) && !canViewReleased(moduleId)
  }

  /**
   * Whether the module is readable in the one source mode the user is in.
   * Draft reads only Draft-capable or device-saved Draft modules; Release reads
   * only released modules. The main viewer never mixes the two sources.
   */
  function canReadInCurrentMode(moduleId: string): boolean {
    return canReadInSource(moduleId, effectiveViewMode.value)
  }

  /** Whether the module is readable from the named source on this device. */
  function canReadInSource(moduleId: string, source: ContentMode): boolean {
    return source === 'draft' ? canReadDraft(moduleId) : canViewReleased(moduleId)
  }

  function recordFailure(failures: ContentLoadFailures, moduleId: string, kind: ContentKind): void {
    const current = failures[moduleId] ?? {}
    failures[moduleId] = { ...current, [kind]: true }
  }

  function clearFailure(failures: ContentLoadFailures, moduleId: string, kind: ContentKind): void {
    const current = failures[moduleId]
    if (!current?.[kind]) return
    const next = { ...current }
    delete next[kind]
    if (Object.keys(next).length === 0) delete failures[moduleId]
    else failures[moduleId] = next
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
    return !usesDraftContent(moduleId) && manifestLoadFailed.value
  }

  const hasContentLoadFailures = computed(
    (): boolean => manifestLoadFailed.value || Object.keys(contentLoadFailures.value).length > 0,
  )

  function isRuleAvailable(ruleId: string): boolean {
    return rulesById.value.has(ruleId)
  }

  /**
   * Switch the selected content source as one transaction. The target is
   * prepared into a one-shot staging map with its own failure map, so the
   * outgoing source keeps rendering while a slow target loads. Availability is
   * checked first; then content maps, the selected source, the device choice,
   * and the open Rule identity all commit at one point. Nothing from the
   * outgoing source is kept after the commit, and a refused or failed switch
   * never touches the active reader.
   */
  async function switchViewMode(
    mode: ContentMode,
    options: SourceSwitchOptions = {},
  ): Promise<SourceSwitchOutcome> {
    const openRule = options.openRule ?? null
    const refused = (reason: SourceSwitchReason): SourceSwitchOutcome => ({
      ok: false,
      reason,
      mode: effectiveViewMode.value,
      ruleId: null,
      failures: [],
    })

    if (!isSourceAvailable(mode)) return refused('unavailable')
    if (readerSession.switching) return refused('busy')
    if (viewMode.value === mode) {
      return {
        ok: true,
        reason: 'unchanged',
        mode: effectiveViewMode.value,
        ruleId: translateSwitchRule(openRule, activeMaps()),
        failures: [],
      }
    }

    const systemId = systemStore.currentSystem?.id
    if (!systemId) {
      // No open System: there is no content to prepare, only a selection.
      viewMode.value = mode
      return {
        ok: true,
        reason: 'switched',
        mode,
        ruleId: openRule?.id ?? null,
        failures: [],
      }
    }

    // The switch run owns `switching` and supersession: a newer source switch
    // or a new reader session replaces this preparation instead of racing it.
    const outcome = await readerSession.run(systemId, 'switch', (session) => {
      const target: ContentMaps = { rules: {}, index: {}, gameData: {} }
      const stagedFailures: ContentLoadFailures = {}
      const modules = systemStore.modules.filter((module) => canReadInSource(module.id, mode))
      return loadMissingModules(systemId, modules, {
        maps: target,
        source: mode,
        failures: stagedFailures,
      }).then((): SourceSwitchOutcome => {
        if (!session.isCurrent()) return refused('stale')

        const failures = flattenFailures(stagedFailures)
        // Nothing loaded and at least one kind failed => the target is unusable.
        // An empty but successfully loaded source is a valid target and commits.
        if (!hasAnyContent(target) && failures.length > 0) return refused('failed')

        // Commit point: the content maps, the selected source, the persisted
        // device choice, and the translated open Rule identity move together.
        rulesByModule.value = target.rules
        indexEntriesByModule.value = target.index
        gameDataByModule.value = target.gameData
        contentLoadFailures.value = stagedFailures
        viewMode.value = mode
        readerContextStore.setSourceMode(systemId, mode)

        return {
          ok: true,
          reason: 'switched',
          mode,
          ruleId: translateSwitchRule(openRule, target),
          failures,
        }
      })
    })

    return outcome ?? refused('stale')
  }

  /**
   * Translate the open Rule into the committed source once. The stable id is
   * used when the target carries it; older released snapshots key Rules by a
   * different id, so the Rule number (within its Module, or system-wide when
   * unambiguous) is the fallback.
   */
  function translateSwitchRule(
    openRule: SourceSwitchRule | null,
    maps: ContentMaps,
  ): string | null {
    if (!openRule) return null

    const rules = Object.values(maps.rules).flat()
    if (rules.some((rule) => rule.id === openRule.id)) return openRule.id
    if (!openRule.number) return null

    if (openRule.moduleId) {
      return (
        (maps.rules[openRule.moduleId] ?? []).find((rule) => rule.number === openRule.number)?.id ??
        null
      )
    }

    const matches = rules.filter((rule) => rule.number === openRule.number)
    return matches.length === 1 ? matches[0]!.id : null
  }

  /** Flatten staged failures for the outcome. */
  function flattenFailures(failures: ContentLoadFailures): SourceSwitchFailure[] {
    return Object.entries(failures).flatMap(([moduleId, kinds]) =>
      (Object.keys(kinds) as ContentKind[]).map((kind) => ({ moduleId, kind })),
    )
  }

  /** Whether a staged target produced any loaded kind (even an empty list). */
  function hasAnyContent(maps: ContentMaps): boolean {
    return (
      Object.keys(maps.rules).length > 0 ||
      Object.keys(maps.index).length > 0 ||
      Object.keys(maps.gameData).length > 0
    )
  }

  /** Whether the Draft source is readable on this device right now. */
  const draftSourceAvailable = computed((): boolean =>
    systemStore.modules.some((m) => canReadDraft(m.id)),
  )

  /** Whether the Released source is readable on this device right now. */
  const releaseSourceAvailable = computed((): boolean =>
    systemStore.modules.some((m) => canViewReleased(m.id)),
  )

  function isSourceAvailable(mode: ContentMode): boolean {
    return mode === 'draft' ? draftSourceAvailable.value : releaseSourceAvailable.value
  }

  /**
   * Whether the Draft/Released control should be offered. A cached Draft copy
   * makes Draft available even while offline or signed out; online permission
   * can additionally expose a Draft source that may still be downloaded.
   */
  const canSwitchView = draftSourceAvailable

  /**
   * The one displayed-source projection. Every authoring gate and content
   * loader reads this instead of the private writable selection (`viewMode`),
   * so controls can never disagree with the source on screen.
   *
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
   * True when the reader is showing a saved Draft copy whose Draft access the
   * current account cannot verify. The copy stays readable but read-only.
   */
  const draftAccessUnverified = computed((): boolean => {
    if (readOnly.value || effectiveViewMode.value !== 'draft') return false
    return [...cachedDraftModuleIds.value].some((moduleId) => !canViewDraft(moduleId))
  })

  // ---------------------------------------------------------------------------
  // Authoring capabilities
  //
  // Every authoring control asks one capability read. Each read combines the
  // API permission, the read-only state, and the displayed source here, once,
  // so no surface has to re-derive the conjunction.
  // ---------------------------------------------------------------------------

  /**
   * Whether this reader may write this Module's Draft content at all: a
   * signed-in, connected reader whose displayed source for the Module is
   * server-verified Draft content. Operation reads add their permission key.
   */
  function canAuthorDraft(moduleId: string): boolean {
    return !readOnly.value && usesDraftContent(moduleId) && canViewDraft(moduleId)
  }

  /** Whether the API permission map grants one Module permission. */
  function grants(moduleId: string, permission: keyof ModulePermissions): boolean {
    return permissionsFor(moduleId)?.[permission] ?? false
  }

  /** Edit a Module's Draft Rule or Index content. */
  function canEditContent(moduleId: string): boolean {
    return canAuthorDraft(moduleId) && grants(moduleId, 'content.edit')
  }

  /** Delete Draft content; the backend authorizes deletion with `content.edit`. */
  function canDeleteContent(moduleId: string): boolean {
    return canAuthorDraft(moduleId) && grants(moduleId, 'content.edit')
  }

  /**
   * Mark a Rule, Index entry, or game datum as proofread. Proofreading follows
   * the permission rather than the displayed source: the backend authorizes it
   * against the target entity's Module, so a proofreader may review Released
   * content without Draft read access.
   */
  function canProofread(moduleId: string): boolean {
    return !readOnly.value && grants(moduleId, 'content.proofread')
  }

  /** Whether at least one Module permits proofreading for this reader. */
  const canProofreadAnyModule = computed(
    (): boolean =>
      !readOnly.value &&
      systemStore.modules.some((m) => m.permissions?.['content.proofread'] ?? false),
  )

  /** The system-wide proofread list, offered when any Module can be proofread now. */
  const canProofreadSystem = computed((): boolean =>
    systemStore.modules.some((m) => canProofread(m.id)),
  )

  /** Amend the latest Released snapshot from the Released view (back-edit). */
  function canAmendLatestRelease(moduleId: string): boolean {
    return (
      !readOnly.value &&
      !usesDraftContent(moduleId) &&
      hasReleasedContent(moduleId) &&
      grants(moduleId, 'version.amend_latest')
    )
  }

  /** Apply a Draft correction to the latest Released snapshot while editing Draft. */
  function canPropagateToRelease(moduleId: string): boolean {
    return (
      canAuthorDraft(moduleId) &&
      hasReleasedContent(moduleId) &&
      grants(moduleId, 'version.amend_latest')
    )
  }

  /**
   * Manage this Module's metadata. Module management is not source-scoped, so
   * the displayed source is not part of this decision.
   */
  function canManageModule(moduleId: string): boolean {
    return !readOnly.value && grants(moduleId, 'module.update')
  }

  /** Run the system-wide broken-link lint. */
  const canLint = computed(
    (): boolean =>
      !readOnly.value &&
      ((systemStore.currentSystem?.permissions?.['system.manage'] ?? false) ||
        systemStore.modules.some((m) => m.permissions?.['content.edit'] ?? false)),
  )

  watch(
    [offline, viewMode, canSwitchView, localReader],
    ([isOffline, mode, canSwitch, deviceLocal]): void => {
      if (deviceLocal || !canSwitch || mode === 'release') {
        draftSessionActive.value = false
      } else if (!isOffline) {
        draftSessionActive.value = true
      }
    },
    { immediate: true },
  )

  const releaseViewEmpty = computed(
    (): boolean =>
      effectiveViewMode.value === 'release' &&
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
   * The single lookup index the Rule-reference resolver reads. Building it here
   * keeps the internal computed maps private while giving rendering,
   * navigation, and validation one shared precedence.
   */
  const ruleReferenceLookup = computed((): RuleReferenceLookup => ({
    globalRuleNumbers: globalRuleNumbers.value,
    moduleBySlug: (slug) => moduleBySlug.value.get(slug),
    coreModule: () => coreModule.value,
    ruleInModule: (moduleId, number) => rulesByModuleNumber.value.get(moduleId)?.get(number),
    ruleByGlobalNumberKey: (key) => rulesByGlobalNumberKey.value.get(key),
    isAmbiguousGlobalNumberKey: (key) => ambiguousRuleNumbers.value.has(key),
    isActiveModule: (moduleId) => moduleById.value.has(moduleId),
    hasRuleLoadFailure,
    hasReadableRuleLoadFailure: () =>
      readableModules.value.some((module) => hasRuleLoadFailure(module.id)),
  }))

  function resolveReference(ref: string, opts?: RuleLinkContext): RuleReferenceResolution {
    return resolveRuleReferenceResolution(ref, opts ?? {}, ruleReferenceLookup.value)
  }

  /**
   * Projection of the shared resolution: the target of a single reference, or
   * null when it does not resolve (including ranges).
   */
  function resolveRuleReference(number: string, opts?: RuleLinkContext): Rule | null {
    return resolveReference(number, opts).rule
  }

  /**
   * Projection of the shared resolution: the endpoints of a navigable range.
   * A single reference, a missing endpoint, a cross-Module range, and a range
   * rendering disables (error, unavailable, or ambiguous) all resolve to null.
   */
  function resolveRuleRange(ref: string, opts?: RuleLinkContext): { from: Rule; to: Rule } | null {
    const resolution = resolveReference(ref, opts)
    if (!resolution.range || (resolution.state !== 'active' && resolution.state !== 'inactive')) {
      return null
    }
    const { from, to } = resolution.range
    if (!from || !to || from.module_id !== to.module_id) return null
    return { from, to }
  }

  /**
   * Projection of the shared resolution: the state rendering uses to classify a
   * rendered Rule link. A range aggregates `error > unavailable > ambiguous`,
   * requires both endpoints in one Module, and is inactive only when every
   * endpoint is inactive.
   */
  function ruleReferenceState(ref: string, opts?: RuleLinkContext): RuleLinkState {
    return resolveReference(ref, opts).state
  }

  /**
   * Projection of the shared resolution: validation accepts only a reference
   * the resolver classifies as active or inactive, so it agrees with rendering
   * on ambiguous, unavailable, and failed targets (including ranges).
   */
  function hasRuleReference(ref: string, moduleId: string): boolean {
    const state = resolveReference(ref, { moduleId }).state
    return state === 'active' || state === 'inactive'
  }

  /**
   * The slug shown for a link's module qualifier: `core` maps to the core
   * module's actual slug, while explicit slugs and unknown qualifiers pass
   * through unchanged.
   */
  function ruleModuleSlug(slug: string): string {
    const module = slug === 'core' ? coreModule.value : moduleBySlug.value.get(slug)
    return module?.slug ?? slug
  }

  /**
   * The one sorted Rule forest over every loaded Module. The three tree views
   * below project it so tree rendering, depth-based loading, and Rule ranges
   * share one traversal instead of re-walking the content maps.
   */
  const ruleTree = computed(() => buildRuleTree(rulesByModule.value))

  /** Pre-sorted children lookup: parent_id (or null for roots) → Rule[] */
  const childrenMap = computed((): Map<string | null, Rule[]> => ruleTree.value.childrenMap)

  /** Map of rule_id → depth (roots = 0). */
  const ruleDepths = computed((): Map<string, number> => ruleTree.value.ruleDepths)

  /**
   * All rules for each module in depth-first traversal order.
   * Used for rule range calculations.
   */
  const flattenedRulesByModule = computed(
    (): Map<string, Rule[]> => ruleTree.value.flattenedRulesByModule,
  )

  /**
   * Each Module's top-level Rules, ordered by `sort_order`, projected once from
   * the shared forest. The tree, the grouped TOC, and the flat TOC all read this
   * instead of filtering the content maps themselves.
   */
  const rootRulesByModule = computed((): Map<string, Rule[]> => ruleTree.value.rootRulesByModule)

  /** A Module's top-level Rules; empty when it has no loaded roots. */
  function rootRulesFor(moduleId: string): Rule[] {
    return rootRulesByModule.value.get(moduleId) ?? []
  }

  /**
   * Top-level rules across the active modules, ordered module-first (core, then
   * non-core by `sort_order`) and by `sort_order` within each module.
   *
   * Used only by `global_rule_numbers` systems, which render the whole system as
   * one flat tree without per-module headers.
   */
  const flatRootRules = computed((): Rule[] =>
    activeModules.value.flatMap((mod) => rootRulesFor(mod.id)),
  )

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

  /**
   * The active Sequence of Play: the selected Module's SOP first, otherwise
   * the Core module's SOP. Null when neither has one.
   */
  const activeSop = computed((): GameDatum | null => {
    const singular = singularModule.value
    const singularSop = singular
      ? (gameDataByModule.value[singular.id] ?? []).find((datum) => datum.type === 'sop')
      : undefined
    if (singularSop) return singularSop

    const core = coreModule.value
    if (!core || core.id === singular?.id) return null
    return (gameDataByModule.value[core.id] ?? []).find((datum) => datum.type === 'sop') ?? null
  })

  function resolveModuleFormationRoster(
    moduleId: string,
  ): { datum: GameDatum; roster: FormationRoster } | null {
    const formations = (gameDataByModule.value[moduleId] ?? []).filter(
      (entry) => entry.type === 'formation',
    )
    if (formations.length !== 1) return null

    const datum = formations[0]!
    const roster = parseFormationRoster(datum.content)
    return roster ? { datum, roster } : null
  }

  /**
   * The active Formation Manager roster: the selected Module's single valid
   * formation Game data record first, otherwise the Core module's. A module
   * with multiple rows or invalid content supplies no roster, and the resolved
   * state scope stays the active singular module id.
   */
  const activeFormationRoster = computed((): ActiveFormationRoster | null => {
    const singular = singularModule.value
    let resolved = singular ? resolveModuleFormationRoster(singular.id) : null

    if (!resolved) {
      const core = coreModule.value
      if (core && core.id !== singular?.id) {
        resolved = resolveModuleFormationRoster(core.id)
      }
    }
    if (!resolved) return null

    return {
      datum: resolved.datum,
      moduleId: singular?.id ?? resolved.datum.module_id,
      roster: resolved.roster,
    }
  })

  /**
   * Active game data of one type across the browsing scope, resolved by slug
   * so a selected Module's record overrides Core's record under the same slug.
   */
  function activeGameDataBySlug(type: GameDatum['type']): GameDatum[] {
    const bySlug = new Map<string, GameDatum>()
    for (const module of activeModules.value) {
      for (const datum of gameDataByModule.value[module.id] ?? []) {
        if (datum.type === type) bySlug.set(datum.slug, datum)
      }
    }
    return [...bySlug.values()]
  }

  /**
   * Active Tables across the browsing scope, resolved by slug (a selected
   * Module's table overrides Core's table under the same slug).
   */
  const activeTables = computed((): GameDatum[] => activeGameDataBySlug('table'))

  /**
   * Active Vehicles across the browsing scope, resolved by slug (a selected
   * Module's vehicle overrides Core's vehicle under the same slug).
   */
  const activeVehicles = computed((): GameDatum[] => activeGameDataBySlug('vehicle'))

  /**
   * Active Ordnance across the browsing scope, resolved by slug (a selected
   * Module's ordnance overrides Core's ordnance under the same slug).
   */
  const activeOrdnance = computed((): GameDatum[] => activeGameDataBySlug('ordnance'))

  /** Whether the active scope supplies any vehicle or ordnance data. */
  const hasTankData = computed(
    (): boolean => activeVehicles.value.length + activeOrdnance.value.length > 0,
  )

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
  async function loadCachedManifest(systemId: string): Promise<boolean> {
    const loaded = await readerSession.run(systemId, 'background', async (session) => {
      let cached: Awaited<ReturnType<typeof cacheStore.getCachedSystem>>
      try {
        cached = await cacheStore.getCachedSystem(systemId)
      } catch {
        return false
      }
      if (!session.isCurrent()) return false
      if (!cached) return false

      const map: Record<string, ManifestEntry> = {}
      for (const module of cached.modules) {
        let entry: ManifestEntry | undefined
        try {
          entry = await cacheStore.getCachedManifest(systemId, module.id)
        } catch {
          entry = undefined
        }
        if (!session.isCurrent()) return false
        if (entry) map[module.id] = entry
      }
      if (!session.isCurrent()) return false
      manifestByModule.value = map
      manifestLoadFailed.value = false
      return true
    })
    return loaded ?? false
  }

  /**
   * Detect which Modules already have a Draft copy on this device. Reading a
   * saved copy is independent of the current account's Draft permission.
   */
  async function loadCachedDraftAvailability(systemId: string): Promise<void> {
    await readerSession.run(systemId, 'background', async (session) => {
      const moduleIds = await Promise.all(
        systemStore.modules.map(async (module) => {
          const cached = await readCachedSource<Rule>(systemId, module.id, 'draft', 'rules')
          return cached ? module.id : null
        }),
      )
      if (!session.isCurrent()) return
      cachedDraftModuleIds.value = new Set(moduleIds.filter((id): id is string => id !== null))
    })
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
      cachedDraftModuleIds.value.size > 0 ||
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
  async function fetchManifest(systemId: string): Promise<void> {
    await readerSession.run(systemId, 'background', async (session) => {
      const stale = (): boolean => !session.isCurrent()
      try {
        if (readOnly.value) {
          await loadCachedManifest(systemId)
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
        manifestLoadFailed.value = true
      }
    })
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
   * Every Module whose Draft content this account may read, including inactive
   * Modules. Draft access is independent of the Released device-only marker: a
   * server Module that still grants `content.view_draft` may be refreshed even
   * when its Released copy is device-only.
   */
  function draftReadableModules(): Module[] {
    return systemStore.modules.filter((module) => canViewDraft(module.id))
  }

  /**
   * Read one cached content kind for a source without letting a cache failure
   * break the reader. The cache store keeps Draft and Released records separate;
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
   * Apply a successful mutation to the device's saved copy of one source. The
   * server already accepted the change, so a failed patch must never fail the
   * mutation; the next offline sync repairs the copy.
   */
  async function patchCachedSource<T>(
    systemId: string,
    moduleId: string,
    source: ContentMode,
    kind: ContentKind,
    mutate: (items: T[]) => T[],
    options: UpdateCachedSourceItemsOptions = {},
  ): Promise<void> {
    try {
      await cacheStore.updateCachedSourceItems<T>(systemId, moduleId, source, kind, mutate, options)
    } catch {
      // The in-memory reader already reflects the change; sync rewrites the cache.
    }
  }

  /**
   * The one path a successful content write takes. The store supplies the
   * loaded maps and the saved-copy patch; the seam owns the locate-and-replace,
   * the subtree removal, and the live-versus-saved mirroring rule.
   */
  const mutations = createContentMutations({
    loadedRules: (moduleId) => rulesByModule.value[moduleId],
    storeRules: (moduleId, rules) => {
      rulesByModule.value[moduleId] = rules
    },
    loadedIndexEntries: (moduleId) => indexEntriesByModule.value[moduleId],
    storeIndexEntries: (moduleId, entries) => {
      indexEntriesByModule.value[moduleId] = entries
    },
    patchSavedCopy: (systemId, moduleId, source, kind, change, expectedVersionId) =>
      patchCachedSource(systemId, moduleId, source, kind, change, { expectedVersionId }),
  })

  /**
   * Refresh the device's Draft copies for every Module this account may read.
   * The refresh never touches Released records. It runs in its own background
   * run and reports a failed request when superseded so the sync can surface it.
   */
  async function syncDraftCache(systemId: string): Promise<DraftCacheOutcome> {
    const outcome = await readerSession.run(
      systemId,
      'background',
      (session): DraftCacheOutcome | Promise<DraftCacheOutcome> => {
        const moduleIds = draftReadableModules().map((module) => module.id)
        if (moduleIds.length === 0) return 'no-content'
        return cacheStore.syncDraftSystem(systemId, moduleIds, session.signal)
      },
    )
    return outcome ?? 'request-failed'
  }

  /**
   * Adopt refreshed Draft copies in place when Draft is the selected source.
   * Released readers keep their displayed source; the refreshed Draft records
   * are read when Draft is next selected. A partial refresh only adopts the
   * Modules that produced a copy and never clears an existing failure.
   */
  async function reloadDraftContent(systemId: string, partial = false): Promise<void> {
    if (readOnly.value || effectiveViewMode.value !== 'draft') return

    await readerSession.run(systemId, 'background', async (session) => {
      const modules = draftReadableModules()
      await Promise.allSettled(
        modules.map(async (module) => {
          const [rules, indexEntries, gameData] = await Promise.all([
            readCachedSource<Rule>(systemId, module.id, 'draft', 'rules'),
            readCachedSource<IndexEntry>(systemId, module.id, 'draft', 'index'),
            readCachedSource<GameDatum>(systemId, module.id, 'draft', 'game-data'),
          ])
          if (!session.isCurrent() || !canReadDraft(module.id)) return
          if (effectiveViewMode.value !== 'draft') return

          if (rules) rulesByModule.value[module.id] = normalizeRules(rules.items)
          if (indexEntries) {
            indexEntriesByModule.value[module.id] = normalizeIndexEntries(indexEntries.items)
          }
          if (gameData) gameDataByModule.value[module.id] = normalizeGameData(gameData.items)
          if (partial) return
          if (rules) clearFailure(contentLoadFailures.value, module.id, 'rules')
          if (indexEntries) clearFailure(contentLoadFailures.value, module.id, 'index')
          if (gameData) clearFailure(contentLoadFailures.value, module.id, 'game-data')
        }),
      )
    })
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
  async function syncOfflineCopy(systemId: string): Promise<CacheSyncOutcome | null> {
    if (readOnly.value) return null

    // The sync run owns `syncing` and supersession; its context is the only
    // writer of the stale and sync-error state.
    const outcome = await readerSession.run(systemId, 'sync', async (session) => {
      try {
        const [outcome, draftOutcome] = await Promise.all([
          cacheStore.syncSystem(systemId, releasedCacheTargets(), session.signal),
          syncDraftCache(systemId).catch((error: unknown): DraftCacheOutcome => {
            if (isCancellation(error) || session.signal.aborted) return 'request-failed'
            throw error
          }),
        ])
        if (!session.isCurrent()) return null

        const releasedFailed = outcome === 'request-failed'
        const draftPartial = draftOutcome === 'partial'
        const draftFailed = draftOutcome === 'request-failed' || draftPartial
        if (releasedFailed || draftFailed) {
          session.reportSyncError(
            draftPartial
              ? 'Some Modules could not be updated. Any copy already on this device is still available.'
              : 'Could not update the offline copy. Any copy already on this device is still available.',
          )
        } else {
          session.clearSyncError()
        }

        if (!releasedFailed && !draftFailed && !manifestLoadFailed.value) {
          session.clearStale()
        }
        if (draftOutcome === 'pinned' || draftOutcome === 'partial') {
          await loadCachedDraftAvailability(systemId)
          if (!session.isCurrent()) return null
          // A Draft-only System needs its own registry entry so it can be opened
          // from the cached-systems screen after a cold restart.
          if (systemStore.currentSystem) {
            await cacheStore.recordDraftSystemCopy(
              systemId,
              systemStore.currentSystem,
              systemStore.modules,
              [...cachedDraftModuleIds.value],
            )
            if (!session.isCurrent()) return null
          }
          await reloadDraftContent(systemId, draftPartial)
        }
        if (!session.isCurrent()) return null
        return releasedFailed ? null : outcome
      } catch (error) {
        if (!session.isCurrent() || isCancellation(error)) return null
        const detail = error instanceof Error ? error.message : ''
        session.reportSyncError(
          detail
            ? `${detail} Any copy already on this device is still available.`
            : 'Could not update the offline copy. Any copy already on this device is still available.',
        )
        return null
      }
    })

    return outcome ?? null
  }

  /**
   * Clear the device-copy failure and saved-copy marker. A guarded session
   * operation: it is a no-op once the run it belongs to has been superseded.
   */
  function clearOfflineSyncError(): void {
    const systemId = systemStore.currentSystem?.id
    if (!systemId) return
    void readerSession.run(systemId, 'background', (session) => {
      session.clearSyncError()
      session.clearStale()
    })
  }

  /** True while an existing device copy is being shown before a refresh lands. */
  function markDeviceCopyStale(): void {
    if (readOnly.value) return
    const systemId = systemStore.currentSystem?.id
    if (!systemId) return
    void readerSession.run(systemId, 'background', (session) => {
      session.markStale()
    })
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
  async function loadDeviceCopy(systemId: string): Promise<boolean> {
    const loaded = await readerSession.run(systemId, 'background', async (session) => {
      const hydrated = await systemStore.hydrateCachedSystem(systemId)
      if (!hydrated || !session.isCurrent()) return false

      await loadCachedManifest(systemId)
      if (!session.isCurrent()) return false

      await loadCachedDraftAvailability(systemId)
      if (!session.isCurrent()) return false

      // Restore the device's last selected source. A later server response cannot
      // silently switch it; only an explicit source change may do that.
      draftSessionActive.value = false
      initializeSourceMode()
      if (!session.isCurrent()) return false

      await loadMissingModules(systemId, readableModules.value)
      return session.isCurrent()
    })
    return loaded ?? false
  }

  /**
   * Adopt a refreshed device copy into the reader. Only Released content is
   * re-read, so a Draft session and its open editor are untouched. The
   * refreshed cache is authoritative; updates replace same-id entities in
   * place, keeping an open Rule resolvable wherever the new snapshot still
   * contains it.
   */
  async function reloadReleasedContent(systemId: string): Promise<void> {
    await readerSession.run(systemId, 'background', async (session) => {
      if (readOnly.value || !session.isCurrent()) return

      const modules = readableModules.value.filter((module) => !usesDraftContent(module.id))
      await Promise.allSettled([
        ...modules.map((module) => fetchRules(systemId, module.id)),
        ...modules.map((module) => fetchIndexEntries(systemId, module.id)),
        ...modules.map((module) => fetchGameData(systemId, module.id)),
      ])
    })
  }

  /**
   * Fetch a JSON collection from an absolute URL using the authenticated axios
   * instance. Cookies and XSRF token are sent automatically. Throws on fetch
   * failure so the caller can report it instead of treating the content as
   * merely unavailable.
   */
  async function fetchAuthenticatedCollection<T>(
    url: string,
    signal: AbortSignal,
  ): Promise<T[] | null> {
    const json = await request<T[]>({ method: 'GET', url, signal })
    return Array.isArray(json) ? json : null
  }

  /**
   * Whether a cached Released copy belongs to the manifest's current version.
   * A device-only Module and a permitted online read share this one rule.
   */
  function isCurrentRelease<T>(
    cached: CachedSourceContent<T> | null,
    moduleId: string,
  ): cached is CachedSourceContent<T> {
    return cached !== null && cached.versionId === manifestByModule.value[moduleId]?.version_id
  }

  /**
   * Read one content kind from one source. This is the one saved-source
   * precedence: a cached copy first, then a permitted network read, and never a
   * fall-through to the other source.
   *
   * Draft reads the cached Draft copy (readable without current server
   * permission) before a permitted Draft endpoint read. Released reads the
   * permission-independent device copy for a device-only Module (only when its
   * version matches the manifest) or a read-only reader, then a version-matched
   * permitted cache, then the manifest URL while `content.view_released` is
   * granted.
   *
   * The caller owns its guard and staleness predicate. The loader stops when
   * the reader changes source; the comparison adds the editor's cancellation
   * signal. `stale` means the caller must discard the result without reporting
   * a load failure.
   */
  async function readSourceKind<T>(
    systemId: string,
    moduleId: string,
    source: ContentMode,
    adapter: ContentKindAdapter<T>,
    context: { signal: AbortSignal; isStale: () => boolean },
  ): Promise<SourceRead<T>> {
    const { signal, isStale } = context
    const kind = adapter.kind

    try {
      if (source === 'draft') {
        const cached = await readCachedSource<T>(systemId, moduleId, 'draft', kind)
        if (isStale()) return { ok: false, reason: 'stale' }
        if (cached) return { ok: true, items: cached.items }

        // A saved copy is missing. A network fetch is allowed only while the
        // server grants Draft access; otherwise report the missing source
        // rather than serving Released or downloading without permission.
        if (readOnly.value || !canViewDraft(moduleId)) {
          return { ok: false, reason: 'missing' }
        }

        const result = await get<ApiCollection<T>>(adapter.draftUrl(systemId, moduleId), { signal })
        if (isStale() || readOnly.value) return { ok: false, reason: 'stale' }
        return result.ok
          ? { ok: true, items: result.data.data }
          : { ok: false, reason: 'failed' }
      }

      // A device-only Module may never be fetched from the server. Its cached
      // Released copy is complete or it reports a load failure.
      if (systemStore.isDeviceOnlyModule(moduleId)) {
        const cached = await readCachedSource<T>(systemId, moduleId, 'release', kind)
        if (isStale()) return { ok: false, reason: 'stale' }
        return isCurrentRelease(cached, moduleId)
          ? { ok: true, items: cached.items }
          : { ok: false, reason: 'missing' }
      }

      // Signed-out and offline readers only use the copy already on the device.
      if (readOnly.value) {
        const cached = await readCachedSource<T>(systemId, moduleId, 'release', kind)
        if (isStale()) return { ok: false, reason: 'stale' }
        return cached ? { ok: true, items: cached.items } : { ok: false, reason: 'missing' }
      }

      const entry = manifestByModule.value[moduleId]
      if (!entry?.content) return { ok: false, reason: 'unavailable' }
      if (!canViewReleased(moduleId)) return { ok: false, reason: 'missing' }

      const cached = await readCachedSource<T>(systemId, moduleId, 'release', kind)
      if (isStale()) return { ok: false, reason: 'stale' }
      if (isCurrentRelease(cached, moduleId)) return { ok: true, items: cached.items }

      const items = await fetchAuthenticatedCollection<T>(
        adapter.manifestUrl(entry.content),
        signal,
      )
      if (isStale()) return { ok: false, reason: 'stale' }
      return items !== null ? { ok: true, items } : { ok: false, reason: 'failed' }
    } catch (error) {
      if (isStale() || isCancellation(error)) return { ok: false, reason: 'stale' }
      return { ok: false, reason: 'failed' }
    }
  }

  /**
   * Load one content kind for a Module from the one source the reader has
   * selected through the shared saved-source read, then write it into the
   * active or staged maps. A missing, unavailable, or failed kind is reported
   * for that kind alone; it never falls through to the other source.
   */
  function loadContentKind<T>(
    systemId: string,
    moduleId: string,
    adapter: ContentKindAdapter<T>,
    options: LoadOptions = {},
  ): Promise<void> {
    return readerSession.run(systemId, 'background', async (session) => {
      const maps = options.maps ?? activeMaps()
      const failures = options.failures ?? contentLoadFailures.value
      // Loading for the selected source must stop when the reader changes source;
      // a staged source switch passes its target explicitly and owns its commit.
      const followsSelection = options.source === undefined
      const source = options.source ?? effectiveViewMode.value
      const kind = adapter.kind
      const stale = (): boolean =>
        !session.isCurrent() ||
        (followsSelection && source !== effectiveViewMode.value) ||
        (source === 'draft' && !canReadDraft(moduleId))

      if (!canReadInSource(moduleId, source)) return

      const read = await readSourceKind(systemId, moduleId, source, adapter, {
        signal: session.signal,
        isStale: stale,
      })

      if (!read.ok) {
        if (read.reason === 'stale') return
        if (read.reason === 'unavailable') clearFailure(failures, moduleId, kind)
        else recordFailure(failures, moduleId, kind)
        return
      }

      adapter.target(maps)[moduleId] = adapter.normalize(read.items)
      clearFailure(failures, moduleId, kind)
    })
  }

  async function fetchRules(
    systemId: string,
    moduleId: string,
    options: LoadOptions = {},
  ): Promise<void> {
    return loadContentKind(systemId, moduleId, contentKindAdapters.rules, options)
  }

  async function updateRule(
    systemId: string,
    moduleId: string,
    ruleId: string,
    data: UpdateRuleRequest,
  ): Promise<ApiResult<Rule>> {
    if (readOnly.value || !canViewDraft(moduleId)) {
      return { ok: false, errors: { form: 'Sign in and reconnect to save changes.' } }
    }

    const result = await put<ApiResource<Rule>, UpdateRuleRequest>(
      `/systems/${systemId}/modules/${moduleId}/rules/${ruleId}`,
      data,
    )

    if (!result.ok) return result

    const raw = markRaw(result.data.data)
    const stored = markRaw({
      ...raw,
      content: toDisplayContent(raw.content),
    })
    await mutations.editRule(
      systemId,
      moduleId,
      ruleId,
      {
        // A Draft edit must not leak into the released snapshot shown to the
        // reader, so the loaded Rules only change while Draft is displayed.
        live: usesDraftContent(moduleId) ? stored : undefined,
        // The saved Draft copy keeps the server's shape (`<br>` line breaks).
        saved: raw,
      },
      { source: 'draft' },
    )
    return { ok: true, data: stored }
  }

  /**
   * Apply an editorial correction to the latest Released snapshot. The
   * snapshot id and expected revision come from `fetchRuleComparison`.
   */
  async function amendReleasedRule(
    systemId: string,
    moduleId: string,
    versionId: string,
    snapshotId: string,
    expectedRevision: number,
    content: string,
    liveRuleId: string | null = null,
  ): Promise<ApiResult<{ revision: number }>> {
    if (readOnly.value || !canViewDraft(moduleId)) {
      return { ok: false, errors: { form: 'Sign in and reconnect to save changes.' } }
    }

    const result = await patch<ApiResource<{ revision: number }>, AmendVersionRequest>(
      `/systems/${systemId}/modules/${moduleId}/versions/${versionId}/amend`,
      {
        entity_type: 'rule',
        entity_id: snapshotId,
        expected_revision: expectedRevision,
        content: { content },
      },
    )

    if (!result.ok) return { ok: false, errors: result.errors }

    await fetchManifest(systemId)

    // The amended content belongs to the snapshot the reader can switch to, so
    // patch the saved Released copy when it was cached from that same version.
    // When Released is the displayed source, also update the reader's Rule now;
    // a Draft-displayed amendment (the follow-up to a Draft edit) leaves the
    // Draft view alone. A copy from another release is left to the offline sync.
    const releaseIsDisplayed = !usesDraftContent(moduleId)
    await mutations.editRule(
      systemId,
      moduleId,
      snapshotId,
      {
        live:
          releaseIsDisplayed && liveRuleId !== null
            ? (rule) => ({ ...rule, content })
            : undefined,
        liveId: liveRuleId ?? undefined,
        saved: (rule) => ({ ...rule, content: toWireContent(content) }),
      },
      { source: 'release', expectedVersionId: versionId },
    )

    return { ok: true, data: result.data.data }
  }

  async function updateIndexEntry(
    systemId: string,
    moduleId: string,
    entryId: string,
    data: UpdateIndexEntryRequest,
  ): Promise<ApiResult<IndexEntry>> {
    if (readOnly.value || !canViewDraft(moduleId)) {
      return {
        ok: false,
        errors: { form: 'Sign in and reconnect to edit this content.' },
      }
    }

    const result = await put<ApiResource<IndexEntry>, UpdateIndexEntryRequest>(
      `/systems/${systemId}/modules/${moduleId}/index-entries/${entryId}`,
      data,
    )

    if (!result.ok) return result

    const raw = markRaw(result.data.data)
    await mutations.editIndexEntry(
      systemId,
      moduleId,
      entryId,
      {
        live: usesDraftContent(moduleId) ? raw : undefined,
        saved: raw,
      },
      { source: 'draft' },
    )
    return { ok: true, data: raw }
  }

  async function fetchIndexEntries(
    systemId: string,
    moduleId: string,
    options: LoadOptions = {},
  ): Promise<void> {
    return loadContentKind(systemId, moduleId, contentKindAdapters.index, options)
  }

  async function fetchGameData(
    systemId: string,
    moduleId: string,
    options: LoadOptions = {},
  ): Promise<void> {
    return loadContentKind(systemId, moduleId, contentKindAdapters.gameData, options)
  }

  /**
   * Read one Rule from both content sources for a back-edit comparison. Both
   * reads go through the same saved-source read as the reader, so the
   * comparison can never disagree with it about the saved copy. The read runs
   * in the reader session so opening another System aborts it; an optional
   * caller signal cancels the comparison on its own. The Released snapshot must
   * be found by its stable `rule_id` and the draft Rule by its stable `id`;
   * neither read falls back to the currently displayed Rule.
   */
  async function fetchRuleComparison(
    systemId: string,
    moduleId: string,
    ruleId: string,
    options: RuleComparisonOptions = {},
  ): Promise<RuleComparison | null> {
    const comparison = await readerSession.run(systemId, 'background', async (session) => {
      const signal = combineAbortSignals([session.signal, options.signal])
      const stale = (): boolean => signal.aborted || !session.isCurrent()

      const entry = manifestByModule.value[moduleId]
      if (!entry?.content) return null
      if (stale()) return null

      const released = await readSourceKind(
        systemId,
        moduleId,
        'release',
        contentKindAdapters.rules,
        { signal, isStale: stale },
      )
      if (!released.ok) return null
      const releasedRule = released.items.find((rule) => rule.rule_id === ruleId)
      if (!releasedRule) return null

      // The displayed Rule is deliberately not consulted; in Release mode it is
      // the released snapshot and would make the comparison meaningless.
      const draft = await readSourceKind(
        systemId,
        moduleId,
        'draft',
        contentKindAdapters.rules,
        { signal, isStale: stale },
      )
      if (!draft.ok && draft.reason === 'stale') return null
      const draftRule = draft.ok ? (draft.items.find((rule) => rule.id === ruleId) ?? null) : null

      return {
        released: {
          snapshotId: releasedRule.id,
          content: toDisplayContent(releasedRule.content),
        },
        draft: draftRule
          ? { rule: draftRule, content: toDisplayContent(draftRule.content) }
          : null,
        expectedRevision: entry.revision ?? 0,
      }
    })
    return comparison ?? null
  }

  /**
   * Fetch every missing content kind for readable modules. A Module can have
   * rules loaded while its Index or game data is still missing or failed, so
   * each kind is tracked and retried independently.
   */
  async function fetchMissingModules(
    systemId: string,
    modules: Module[],
    options: LoadOptions = {},
  ): Promise<Module[]> {
    return loadMissingModules(systemId, modules, options)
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
    const loaded = await readerSession.run(systemId, 'background', () => {
      const maps = options.maps ?? activeMaps()
      const source = options.source ?? effectiveViewMode.value
      const readable = modules.filter((m) => canReadInSource(m.id, source))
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

      return Promise.allSettled([
        ...needRules.map((m) => fetchRules(systemId, m.id, options)),
        ...needIndex.map((m) => fetchIndexEntries(systemId, m.id, options)),
        ...needGameData.map((m) => fetchGameData(systemId, m.id, options)),
      ]).then(() => toLoad)
    })
    return loaded ?? []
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
    moduleId: string,
    ruleId: string,
    mode: RuleDeletionMode,
  ): Promise<ApiResult<void>> {
    if (readOnly.value || !canViewDraft(moduleId)) {
      return {
        ok: false,
        errors: { form: 'Sign in and reconnect to delete this content.' },
      }
    }

    const result = await del<void, { mode: RuleDeletionMode }>(
      `/systems/${systemId}/modules/${moduleId}/rules/${ruleId}`,
      { mode },
    )

    if (result.ok) {
      // A deletion is a Draft write: it never removes a Rule from a displayed
      // Released snapshot. The saved Draft copy applies the same removal rule.
      await mutations.deleteRule(systemId, moduleId, ruleId, mode, {
        source: 'draft',
        live: usesDraftContent(moduleId),
      })
    }

    return result
  }

  /**
   * Reclassify one pending draft change before publishing. The store owns the
   * write so the review composable never builds the draft-changes request.
   */
  async function reclassifyDraftChange(
    systemId: string,
    moduleId: string,
    changeId: string,
    classification: DraftChangeClassification,
  ): Promise<ApiResult<ModuleDraftChange>> {
    const result = await patch<
      ApiResource<ModuleDraftChange>,
      { classification: DraftChangeClassification }
    >(`/systems/${systemId}/modules/${moduleId}/draft-changes/${changeId}`, { classification })

    if (!result.ok) return result

    return { ok: true, data: result.data.data }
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
   * Clears the per-module maps first; a new session generation aborts any
   * earlier refresh and discards its late responses.
   */
  async function refreshContent(systemId: string): Promise<void> {
    readerSession.open(systemId)
    clearPerModuleContent()
    contentLoadFailures.value = {}
    const modules = readableModules.value
    await readerSession.run(systemId, 'open', async (session) => {
      await Promise.allSettled([
        ...modules.map((m) => fetchRules(systemId, m.id)),
        ...modules.map((m) => fetchIndexEntries(systemId, m.id)),
        ...modules.map((m) => fetchGameData(systemId, m.id)),
      ])
      session.ready()
    })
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
    loading,
    selectedModuleId,
    coreModule,
    activeModules,
    beginReaderSession,
    readableModules,
    singularModule,
    rootRulesFor,
    flatRootRules,
    globalRuleNumbers,
    permissionsFor,
    canViewDraft,
    canViewReleased,
    canFetchReleased,
    usesDraftContent,
    contentModeFor,
    effectiveViewMode,
    draftSessionActive,
    localReader,
    readOnly,
    cachedDraftModuleIds,
    hasCachedDraft,
    canReadDraft,
    draftSourceAvailable,
    releaseSourceAvailable,
    selectedSourceMissing,
    draftAccessUnverified,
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
    manifestLoadFailed,
    hasGameDataLoadFailure,
    isRuleAvailable,
    switchViewMode,
    viewSwitching,
    canSwitchView,
    releaseViewEmpty,
    canEditContent,
    canDeleteContent,
    canProofread,
    canProofreadAnyModule,
    canProofreadSystem,
    canAmendLatestRelease,
    canPropagateToRelease,
    canManageModule,
    canLint,
    allRules,
    allLoadedRules,
    rulesById,
    moduleById,
    resolveRuleReference,
    resolveRuleRange,
    ruleReferenceState,
    ruleModuleSlug,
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
    activeSop,
    activeFormationRoster,
    activeTables,
    activeVehicles,
    activeOrdnance,
    hasTankData,
    fetchManifest,
    loadCachedManifest,
    loadDeviceCopy,
    reloadReleasedContent,
    fetchRules,
    fetchRuleComparison,
    updateRule,
    amendReleasedRule,
    updateIndexEntry,
    fetchIndexEntries,
    fetchGameData,
    fetchMissingModules,
    deleteRule,
    reclassifyDraftChange,
    fetchLint,
    refreshContent,
    syncOfflineCopy,
    clearOfflineSyncError,
    clear,
  }
})
