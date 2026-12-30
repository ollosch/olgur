<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch, nextTick } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useFormationManagerStore } from '@/tools/formation-manager/store/formationManager'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useHistoryStore } from '@/stores/history'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useMembershipStore } from '@/stores/membership'
import { useReaderContextStore } from '@/stores/readerContext'
import { useReaderEntryStore } from '@/stores/readerEntry'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useSystemStore } from '@/stores/system'
import { useTankToolStore } from '@/tools/tank/store/tankTool'
import { useTerrainChartStore } from '@/tools/terrain-chart/store/terrainChart'
import { useRuleDelegation } from '@/composables/useRuleDelegation'
import { useRuleSelection } from '@/composables/useRuleSelection'
import { requestLeaveSystemConfirmation } from '@/composables/useLeaveSystemConfirm'
import { useOnline } from '@/composables/useOnline'
import { isCancellation } from '@/lib/http'
import { isTerrainChartAvailableSystem } from '@/tools/terrain-chart/lib/terrainChart'
import {
  normalizeTerrainChartPreferences,
  type TerrainChartPreferences,
} from '@/tools/terrain-chart/lib/terrainChartPreferences'
import type { GameDatum } from '@/types/domain'
import type { SopPreferenceState } from '@/tools/sop/types'

import LeftPanelShell from '@/components/systems/LeftPanelShell.vue'
import SystemHeader from '@/components/systems/SystemHeader.vue'
import SopSurface from '@/tools/sop/components/SopSurface.vue'
import TableSurface from '@/tools/table/components/TableSurface.vue'
import FormationManagerSurface from '@/tools/formation-manager/components/FormationManagerSurface.vue'
import TerrainChartSurface from '@/tools/terrain-chart/components/TerrainChartSurface.vue'
import TankToolSurface from '@/tools/tank/components/TankToolSurface.vue'
import RuleTocRow from '@/components/systems/RuleTocRow.vue'

const route = useRoute()
const router = useRouter()
const systemStore = useSystemStore()
const authStore = useAuthStore()
const contentStore = useContentStore()
const gameDataPanel = useGameDataPanelStore()
const formationManagerStore = useFormationManagerStore()
const appSettings = useAppSettingsStore()
const panelStore = useLeftPanelStore()
const historyStore = useHistoryStore()
const readerContextStore = useReaderContextStore()
const readerEntry = useReaderEntryStore()
const readerSession = useReaderSessionStore()
const membershipStore = useMembershipStore()
const tankToolStore = useTankToolStore()
const terrainChartStore = useTerrainChartStore()
const { online } = useOnline()
// A pinned SOP panel starts open on mount/reload; closing it stays session-local
// and does not clear the persisted pin preference.
gameDataPanel.sopOpen = appSettings.sopPanelPinned

const { systemId, selectedRule, selectRule } = useRuleSelection()

// The opening state belongs to the active reader session; a superseded load
// can never clear or overwrite the spinner of the System that replaced it.
const loading = computed((): boolean => readerSession.loading)

/** Signed-out readers use the same device-local capabilities as offline ones. */
const signedOutReader = computed((): boolean => !authStore.user)

watch(
  signedOutReader,
  (value) => {
    contentStore.setLocalReader(value)
    // Signing out keeps the reader's selected source. A cached Draft copy stays
    // readable in read-only mode; only server-backed downloads and writes stop.
  },
  { immediate: true },
)

// ---------------------------------------------------------------------------
// System loading
//
// SystemView is mounted once per /systems/:systemId and stays mounted while
// navigating between child routes (rule/:ruleId).
// The entry operation re-enters the system only when systemId actually changes.
// It owns local-first content, the background refresh, source restoration, and
// proofreading status; the view keeps routing, history recording, and panels.
// ---------------------------------------------------------------------------

async function openSystem(id: string): Promise<void> {
  await readerEntry.enter(id)
}

onMounted(async () => {
  await openSystem(systemId.value)
})

onBeforeUnmount(() => {
  // Abort pending loads once the reader has been left. This only invalidates
  // the session; the loaded System, reader context, and device cache are
  // preserved for a same-System reopen.
  readerSession.end()
  contentStore.setLocalReader(false)
  gameDataPanel.resetTable()
  gameDataPanel.closeFormationManager()
  gameDataPanel.closeTerrainChart()
  gameDataPanel.closeTankTool()
  formationManagerStore.clearAll()
  tankToolStore.reset()
  terrainChartStore.reset()
})

// Handle direct URL navigation between different systems
watch(systemId, async (newId) => {
  gameDataPanel.resetTable()
  gameDataPanel.closeFormationManager()
  gameDataPanel.closeTerrainChart()
  gameDataPanel.closeTankTool()
  formationManagerStore.clearAll()
  tankToolStore.reset()
  terrainChartStore.reset()
  await openSystem(newId)
})

// Explicit Retry for failed content or a failed device-copy refresh re-runs the
// same entry from the loaded reader. It never runs on reconnect by itself.
async function retryEntry(): Promise<void> {
  try {
    await readerEntry.enter(systemId.value, { retry: true })
  } catch (error) {
    // A deliberate abort belongs to the session that replaced this one; a real
    // failure is reported through the view's error handling.
    if (!isCancellation(error)) throw error
  }
}

// Re-fetch content when the "currently played" module selection changes so the
// composed view (TOC, tree, SOP) reflects the newly scoped active modules.
watch(
  () => contentStore.selectedModuleId,
  async () => {
    if (loading.value) return
    const id = systemId.value
    if (systemStore.currentSystem?.id !== id) return
    const loaded = await contentStore.fetchMissingModules(id, contentStore.activeModules)
    for (const m of loaded) {
      panelStore.expandedModuleIds.add(m.id)
    }
  },
)

// ---------------------------------------------------------------------------
// Confirm before leaving to HomeView
//
// Leaving the system for HomeView is easy to trigger by accident (repeated
// browser "back" presses). Ask for confirmation first; the rule-browsing
// history is intentionally NOT cleared here — it is only cleared when the
// system is actually unloaded (see the reader entry operation above).
// ---------------------------------------------------------------------------

onBeforeRouteLeave(async (to) => {
  if (to.name !== 'home') return true
  return requestLeaveSystemConfirmation()
})

// ---------------------------------------------------------------------------
// History recording
// ---------------------------------------------------------------------------

watch(
  () => route.params['ruleId'] as string | undefined,
  (ruleId) => {
    if (!ruleId) return
    const rule = contentStore.rulesById.get(ruleId)
    const id = systemStore.currentSystem?.id
    if (!rule || !id) return
    historyStore.record({
      type: 'rule',
      id: rule.id,
      systemId: id,
      mode: contentStore.contentModeFor(rule.module_id),
      title: rule.title,
      number: rule.number,
    })
  },
)

// ---------------------------------------------------------------------------
// Tree tab focus: expand ancestors of selected rule when 't' shortcut fires
// ---------------------------------------------------------------------------

watch(
  () => panelStore.treeActivatedTick,
  async () => {
    const revealId = panelStore.revealRuleId
    panelStore.revealRuleId = null

    const rule = revealId ? (contentStore.rulesById.get(revealId) ?? null) : selectedRule.value

    if (!rule) {
      panelStore.pendingFocusRuleId = '__first__'
      return
    }

    let current: typeof rule | undefined = rule
    while (current !== undefined) {
      const parentId = current.parent_id
      if (parentId === null) break
      panelStore.expandedRuleIds.add(parentId)
      current = contentStore.rulesById.get(parentId)
    }

    const module = contentStore.activeModules.find((m) =>
      (contentStore.rulesByModule[m.id] ?? []).some((r) => r.id === rule.id),
    )
    if (module) {
      panelStore.expandedModuleIds.add(module.id)
    }

    await nextTick()
    panelStore.pendingFocusRuleId = rule.id
  },
)

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

useRuleDelegation({
  navigateRule: selectRule,
  navigateRange: (fromRule, toRule) =>
    router.push({
      name: 'system-rule',
      params: { systemId: systemId.value, ruleId: fromRule.id },
      query: { to: toRule.id },
    }),
  getIndexEntriesMap: () => contentStore.indexEntriesByTerm,
})

// ---------------------------------------------------------------------------
// Toolbar actions
//
// The SOP toolbar path opens the real responsive viewer for the active SOP.
// ---------------------------------------------------------------------------

const activeSop = computed((): GameDatum | null => contentStore.activeSop)
const activeFormationRoster = computed(() => contentStore.activeFormationRoster)
const activeTables = computed((): GameDatum[] => contentStore.activeTables)
const isAslSystem = computed(() =>
  isTerrainChartAvailableSystem(systemStore.currentSystem?.slug),
)

function closeTerrainChart(): void {
  gameDataPanel.closeTerrainChart()
  terrainChartStore.clearSelection()
}
const selectedTable = computed((): GameDatum | null => {
  if (gameDataPanel.selectedTableId === null) return null
  return activeTables.value.find((table) => table.id === gameDataPanel.selectedTableId) ?? null
})

const activeTable = computed((): GameDatum | null =>
  gameDataPanel.tableOpen ? selectedTable.value : null,
)

function openTable(table: GameDatum): void {
  gameDataPanel.openTable(table.id)
}

watch(activeSop, (sop) => {
  if (!sop) gameDataPanel.sopOpen = false
})

watch(selectedTable, (table) => {
  if (gameDataPanel.selectedTableId !== null && !table) gameDataPanel.resetTable()
})

watch(activeFormationRoster, (roster) => {
  if (!roster) gameDataPanel.closeFormationManager()
})

watch(() => contentStore.hasTankData, (hasData) => {
  if (!hasData) {
    gameDataPanel.closeTankTool()
    tankToolStore.reset()
  }
})

// SOP preferences are membership-scoped. The viewer only sees serializable
// state plus this persistence adapter, so future Scenario/Tool hooks can
// supply and save the same shape without touching the viewer.
const sopPreferences = computed((): SopPreferenceState => ({
  hiddenTopics:
    readerContextStore.sessionHiddenTopics(systemId.value) ??
    membershipStore.membership?.config?.sop?.hidden_topics ??
    readerContextStore.hiddenTopics(systemId.value),
}))

const canPersistSopPreferences = computed(
  (): boolean => online.value && !signedOutReader.value && membershipStore.membership !== null,
)

const sopSavedPreferences = computed((): SopPreferenceState | null => {
  if (!canPersistSopPreferences.value) return null
  return {
    hiddenTopics: membershipStore.membership?.config?.sop?.hidden_topics ?? [],
  }
})

function updateSopPreferences(state: SopPreferenceState): void {
  readerContextStore.setHiddenTopics(systemId.value, state.hiddenTopics)
}

async function saveSopPreferences(state: SopPreferenceState): Promise<boolean> {
  const result = await membershipStore.updateMembership(systemId.value, {
    sop: { hidden_topics: state.hiddenTopics },
  })
  if (result.ok) {
    readerContextStore.setHiddenTopics(systemId.value, state.hiddenTopics)
  }
  return result.ok
}

// Terrain Effects Chart preferences follow the same membership-scoped
// session -> account -> device adapter seam as SOP.
const terrainChartPreferences = computed((): TerrainChartPreferences => {
  const sessionPreferences = readerContextStore.sessionTerrainChart(systemId.value)
  if (sessionPreferences !== undefined) return sessionPreferences

  const membershipPreferences = signedOutReader.value
    ? undefined
    : membershipStore.membership?.config?.terrain_chart
  if (membershipPreferences) {
    return normalizeTerrainChartPreferences(membershipPreferences)
  }

  return readerContextStore.terrainChart(systemId.value)
})

const canPersistTerrainChartPreferences = computed(
  (): boolean => online.value && !signedOutReader.value && membershipStore.membership !== null,
)

function updateTerrainChartPreferences(state: TerrainChartPreferences): void {
  readerContextStore.setTerrainChart(systemId.value, state)
}

async function saveTerrainChartPreferences(state: TerrainChartPreferences): Promise<boolean> {
  const result = await membershipStore.updateMembership(systemId.value, {
    terrain_chart: state,
  })
  if (result.ok) {
    readerContextStore.setTerrainChart(systemId.value, state)
  }
  return result.ok
}

</script>

<template>
  <div class="h-screen bg-background flex flex-col overflow-hidden">
    <!-- Header -->
    <SystemHeader />

    <div
      v-if="loading"
      class="flex-1 flex items-center justify-center text-muted-foreground text-sm"
    >
      Loading…
    </div>

    <!-- Two-panel layout -->
    <div
      v-else
      class="flex-1 flex flex-col overflow-hidden"
      :style="{ height: 'calc(100vh - 53px)' }"
    >
      <div
        v-if="contentStore.hasContentLoadFailures"
        data-test="content-load-error"
        class="shrink-0 flex items-center gap-2 border-b border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive"
      >
        <span>Some content failed to load. Links to it are disabled until you reload.</span>
        <button class="underline hover:no-underline" @click="retryEntry">Retry</button>
      </div>
      <div
        v-if="contentStore.selectedSourceMissing"
        data-test="source-missing"
        class="shrink-0 flex items-center gap-2 border-b border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive"
      >
        <span>
          The selected
          {{ contentStore.effectiveViewMode === 'draft' ? 'Draft' : 'Released' }} source is not
          available on this device.
          <template v-if="contentStore.readOnly">Sign in and reconnect to load it.</template>
        </span>
      </div>
      <div
        v-if="contentStore.draftAccessUnverified"
        data-test="draft-access-unverified"
        class="shrink-0 flex items-center gap-2 border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-400"
      >
        <span>
          Showing the Draft copy saved on this device. Your account cannot currently verify Draft
          access, so Draft is read-only.
        </span>
      </div>
      <div
        v-if="contentStore.deviceCopyStale"
        data-test="device-copy-stale"
        class="shrink-0 flex items-center gap-2 border-b border-sky-500/40 bg-sky-500/10 px-4 py-2 text-xs text-sky-400"
      >
        <span v-if="contentStore.offlineSyncInProgress">
          Showing the copy saved on this device while checking for updates…
        </span>
        <span v-else>Showing the copy saved on this device. It may be out of date.</span>
      </div>
      <div
        v-if="contentStore.offlineSyncError"
        data-test="offline-cache-error"
        class="shrink-0 flex items-center gap-2 border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-400"
      >
        <span>{{ contentStore.offlineSyncError }}</span>
        <button class="underline hover:no-underline" @click="retryEntry">Retry</button>
      </div>
      <div class="flex flex-1 overflow-hidden relative">
        <!-- Left panel shell (docked and overlay surfaces) -->
        <LeftPanelShell />

        <!-- Main area -->
        <div data-test="reader-area" class="flex-1 flex flex-col overflow-hidden relative">
          <!-- Rule content -->
          <div class="flex-1 overflow-hidden">
            <RouterView v-slot="{ Component }">
              <component :is="Component" v-if="Component" />

              <!-- Top-level TOC: shown when no child route is active -->
              <div v-else class="overflow-auto p-6 h-full">
                <div v-if="contentStore.releaseViewEmpty" class="text-muted-foreground text-sm">
                  No released version yet.
                </div>
                <template v-else>
                  <template v-if="contentStore.globalRuleNumbers">
                    <RuleTocRow
                      v-for="rule in contentStore.flatRootRules"
                      :key="rule.id"
                      :rule="rule"
                      show-version-badge
                      @select="selectRule"
                    />
                  </template>
                  <template v-else>
                    <template v-for="mod in contentStore.activeModules" :key="mod.id">
                      <div v-if="contentStore.rootRulesFor(mod.id).length > 0" class="mb-8">
                        <h2
                          class="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3"
                        >
                          {{ mod.name }}
                        </h2>
                        <RuleTocRow
                          v-for="rule in contentStore.rootRulesFor(mod.id)"
                          :key="rule.id"
                          :rule="rule"
                          @select="selectRule"
                        />
                      </div>
                    </template>
                  </template>
                </template>
              </div>
            </RouterView>
          </div>
        </div>

        <!-- Responsive Sequence of Play surface (right panel above 1500px or
             when pinned, full-screen modal at 1500px or narrower when unpinned). -->
        <!-- One shared right-panel/modal tool surface: an open Table replaces
             the SOP and opening the SOP replaces an open Table. -->
        <SopSurface
          v-if="activeSop && !activeTable"
          :sop="activeSop"
          :open="gameDataPanel.sopOpen"
          :preferences="sopPreferences"
          :saved-preferences="sopSavedPreferences"
          :save-preferences="canPersistSopPreferences ? saveSopPreferences : null"
          :update-preferences="updateSopPreferences"
          @close="gameDataPanel.sopOpen = false"
        />

        <TableSurface
          v-if="activeTable"
          :table="activeTable"
          :tables="activeTables"
          :open="true"
          @close="gameDataPanel.closeTable()"
          @select="openTable"
        />

        <FormationManagerSurface
          v-if="activeFormationRoster"
          :roster="activeFormationRoster.roster"
          :module-id="activeFormationRoster.moduleId"
          :system-id="systemStore.currentSystem?.id ?? systemId"
          :open="gameDataPanel.formationManagerOpen"
          @close="gameDataPanel.closeFormationManager()"
        />

        <TerrainChartSurface
          v-if="isAslSystem"
          :open="gameDataPanel.terrainChartOpen"
          :module-id="contentStore.singularModule?.id ?? null"
          :preferences="terrainChartPreferences"
          :save-preferences="canPersistTerrainChartPreferences ? saveTerrainChartPreferences : null"
          :update-preferences="updateTerrainChartPreferences"
          @close="closeTerrainChart"
        />

        <TankToolSurface
          v-if="contentStore.hasTankData"
          :open="gameDataPanel.tankToolOpen"
          @close="gameDataPanel.closeTankTool()"
        />
      </div>
    </div>
  </div>
</template>
