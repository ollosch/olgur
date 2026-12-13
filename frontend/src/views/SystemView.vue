<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, nextTick } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useHistoryStore } from '@/stores/history'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useProofreadStore } from '@/stores/proofread'
import { useSystemStore } from '@/stores/system'
import { useSopPlaceholderStore } from '@/stores/sopPlaceholder'
import { useRuleDelegation } from '@/composables/useRuleDelegation'
import { useLeftPanelResize } from '@/composables/useLeftPanelResize'
import { useOnline } from '@/composables/useOnline'
import { useInteractionStore } from '@/stores/interaction'
import { requestLeaveSystemConfirmation } from '@/composables/useLeaveSystemConfirm'
import { renderContent } from '@/lib/renderContent'
import { LEFT_PANEL_DOCK_QUERY } from '@/lib/utils'
import type { Rule, Module } from '@/types/domain'

import LeftPanelContent from '@/components/systems/LeftPanelContent.vue'
import SystemHeader from '@/components/systems/SystemHeader.vue'
import SopModal from '@/components/game-data/SopModal.vue'
import SopPlaceholder from '@/components/game-data/SopPlaceholder.vue'
import VersionStatusBadge from '@/components/versions/VersionStatusBadge.vue'

const route = useRoute()
const router = useRouter()
const systemStore = useSystemStore()
const authStore = useAuthStore()
const contentStore = useContentStore()
const appSettings = useAppSettingsStore()
const panelStore = useLeftPanelStore()
const historyStore = useHistoryStore()
const proofreadStore = useProofreadStore()
const sopPlaceholderStore = useSopPlaceholderStore()

const systemId = computed(() => route.params['systemId'] as string)
const loading = ref(true)

const { onOnline, offline } = useOnline()

/** Signed-out readers use the same device-local capabilities as offline ones. */
const signedOutReader = computed((): boolean => !authStore.user)
const deviceLocalReader = computed((): boolean => offline.value || signedOutReader.value)

watch(signedOutReader, (value) => contentStore.setLocalReader(value), { immediate: true })

// ---------------------------------------------------------------------------
// Left panel resize
// ---------------------------------------------------------------------------

const {
  displaySize: leftPanelWidth,
  isDragging: leftDragging,
  startResize: onLeftDragStart,
} = useLeftPanelResize()

const leftPanelStyle = computed(() => ({
  width: `${leftPanelWidth.value}px`,
  minWidth: `${leftPanelWidth.value}px`,
}))

// ---------------------------------------------------------------------------
// Left panel surface
//
// Above the (provisional) breakpoint the left panel is always docked and pushes
// the Rules aside. Below it, an unpinned panel opens from the toolbar as an
// overlay over the Rules, while pinning docks it. The open overlay state lives
// in the store and stays distinct from the persisted pin preference.
// ---------------------------------------------------------------------------

const isWideLeftViewport = useMediaQuery(LEFT_PANEL_DOCK_QUERY)

const leftPanelDocked = computed(() => appSettings.sidebarPinned || isWideLeftViewport.value)

// Preserve the visible panel across responsive changes: entering the docked
// layout closes the overlay, while leaving it (unpinning a small-screen panel
// or shrinking a docked one) reopens the panel as the overlay instead of
// hiding it.
watch(leftPanelDocked, (docked) => {
  panelStore.mobileOpen = !docked
})

// A Sheet left open by an earlier mount must not float over a docked panel.
if (leftPanelDocked.value) panelStore.mobileOpen = false

// ---------------------------------------------------------------------------
// System loading
//
// SystemView is mounted once per /systems/:systemId and stays mounted while
// navigating between child routes (rule/:ruleId, game-data/:gameDatumId, etc.).
// Re-enters the system only when systemId actually changes.
// ---------------------------------------------------------------------------

async function loadSystem(id: string): Promise<void> {
  const previousId = systemStore.currentSystem?.id

  if (previousId === id) {
    loading.value = true
    // The system context is already loaded — this happens when the user
    // navigated to HomeView and back to the same system. Its store data is
    // intentionally kept around (see history clearing below), but any module
    // subscribed to in the meantime still needs its rules/index/game-data fetched.
    //
    // Re-fetch the manifest so a version released in the meantime is picked up,
    // then refresh the device-local copy in the background.
    await systemStore.enterSystem(id, deviceLocalReader.value)
    contentStore.beginReaderSession()
    await contentStore.fetchManifest(id)
    if (deviceLocalReader.value) contentStore.clearOfflineSyncError()
    else void contentStore.syncOfflineCopy(id)
    const loaded = await contentStore.fetchMissingModules(id, contentStore.readableModules)
    for (const m of loaded) {
      panelStore.expandedModuleIds.add(m.id)
    }
    if (!deviceLocalReader.value) await fetchProofreadStatus(id)
    loading.value = false
    return
  }

  loading.value = true

  // Genuinely switching to a different system: unload the previous one so
  // its rule-browsing history doesn't leak into the new context. Merely
  // passing through HomeView and back to the *same* system must not clear it.
  if (previousId) {
    historyStore.clearSystem(previousId)
    proofreadStore.clear()
    contentStore.clear()
  }

  await systemStore.enterSystem(id, deviceLocalReader.value)
  contentStore.beginReaderSession()

  // Fetch the versioned manifest before loading content so that fetchRules /
  // fetchIndexEntries / fetchGameData can route players to static file URLs.
  await contentStore.fetchManifest(id)

  // Maintain the device-local copy automatically while signed in and online.
  // A local reader never requests new content.
  if (deviceLocalReader.value) contentStore.clearOfflineSyncError()
  else void contentStore.syncOfflineCopy(id)

  // Wait for every readable module, active or not, before showing the reader.
  // Cross-module Rule links must never be mistaken for broken links just
  // because their module was inactive at load time.
  await contentStore.fetchMissingModules(id, contentStore.readableModules)

  for (const m of contentStore.activeModules) {
    panelStore.expandedModuleIds.add(m.id)
  }

  if (!deviceLocalReader.value) await fetchProofreadStatus(id)

  loading.value = false
}

async function fetchProofreadStatus(id: string): Promise<void> {
  if (!proofreadStore.canProofread) return
  await proofreadStore.fetchStatus(id)
}

// Re-enter the live system on reconnect so permissions and content reflect
// fresh server data instead of stale cached/snapshot content.
async function reconnect(): Promise<void> {
  const id = systemId.value
  if (systemStore.currentSystem?.id !== id) return
  if (signedOutReader.value) {
    await contentStore.fetchManifest(id)
    await contentStore.fetchMissingModules(id, contentStore.readableModules)
    return
  }

  try {
    const preserveLiveDraft = contentStore.liveSessionActive && contentStore.viewMode === 'draft'
    await systemStore.enterSystem(id)
    await contentStore.fetchManifest(id)
    if (preserveLiveDraft) {
      await contentStore.fetchMissingModules(id, contentStore.readableModules)
    } else {
      await contentStore.refreshContent(id)
    }
    void contentStore.syncOfflineCopy(id)
    await fetchProofreadStatus(id)
  } catch {
    // A failed reconnect leaves cached content in place.
  }
}

function retryOfflineSync(): void {
  const id = systemId.value
  contentStore.clearOfflineSyncError()
  void contentStore.syncOfflineCopy(id)
}

let unregisterOnline: (() => void) | undefined

onMounted(() => {
  loadSystem(systemId.value)
  unregisterOnline = onOnline(reconnect)
})

onBeforeUnmount(() => {
  unregisterOnline?.()
  contentStore.setLocalReader(false)
})

// Handle direct URL navigation between different systems
watch(systemId, (newId) => loadSystem(newId))

// Re-fetch content when the "currently played" module selection changes so the
// composed view (TOC, tree, SOP) reflects the newly scoped active modules.
watch(
  () => contentStore.selectedModuleId,
  async () => {
    if (loading.value) return
    if (systemStore.currentSystem?.id !== systemId.value) return
    const loaded = await contentStore.fetchMissingModules(
      systemId.value,
      contentStore.activeModules,
    )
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
// system is actually unloaded (see loadSystem above).
// ---------------------------------------------------------------------------

onBeforeRouteLeave(async (to) => {
  if (to.name !== 'home') return true
  return requestLeaveSystemConfirmation()
})

// ---------------------------------------------------------------------------
// Derived state
// ---------------------------------------------------------------------------

/**
 * The currently displayed rule (if any), derived from the active child route.
 * Used by the left panel tree for highlighting and by the history recorder.
 */
const selectedRule = computed((): Rule | null => {
  const ruleId = route.params['ruleId'] as string | undefined
  if (!ruleId) return null
  return contentStore.rulesById.get(ruleId) ?? null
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

function selectRule(rule: Rule): void {
  router.push({ name: 'system-rule', params: { systemId: systemId.value, ruleId: rule.id } })
  panelStore.mobileOpen = false
}

function togglePin(): void {
  appSettings.sidebarPinned = !appSettings.sidebarPinned
  if (appSettings.sidebarPinned) {
    panelStore.mobileOpen = false
  }
}

function toggleModule(moduleId: string): void {
  if (panelStore.expandedModuleIds.has(moduleId)) {
    panelStore.expandedModuleIds.delete(moduleId)
  } else {
    panelStore.expandedModuleIds.add(moduleId)
  }
}

function buildTopLevelRules(rules: Rule[]): Rule[] {
  return rules.filter((r) => r.parent_id === null).sort((a, b) => a.sort_order - b.sort_order)
}

function getModuleRules(mod: Module): Rule[] {
  return contentStore.rulesByModule[mod.id] ?? []
}

useRuleDelegation(selectRule, () => contentStore.indexEntriesByTerm)
useInteractionStore().registerNavigate(
  selectRule,
  (number, opts) => contentStore.resolveRuleReference(number, opts),
  () => contentStore.indexEntriesByTerm,
  (fromRule, toRule) =>
    router.push({
      name: 'system-rule',
      params: { systemId: systemId.value, ruleId: fromRule.id },
      query: { to: toRule.id },
    }),
)

// ---------------------------------------------------------------------------
// Toolbar actions
//
// The SOP toolbar path opens a responsive placeholder. The legacy viewer is
// retained for the deferred reader work.
// ---------------------------------------------------------------------------

function openSop(): void {
  sopPlaceholderStore.openPlaceholder()
}
</script>

<template>
  <div class="h-screen bg-background flex flex-col overflow-hidden">
    <!-- Header -->
    <SystemHeader
      :selected-rule="selectedRule"
      :get-module-rules="getModuleRules"
      :build-top-level-rules="buildTopLevelRules"
      @select="selectRule"
      @toggle-module="toggleModule"
      @toggle-pin="togglePin"
      @open-sop="openSop"
    />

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
        <button class="underline hover:no-underline" @click="reconnect">Retry</button>
      </div>
      <div
        v-if="contentStore.offlineSyncError"
        data-test="offline-cache-error"
        class="shrink-0 flex items-center gap-2 border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-400"
      >
        <span>{{ contentStore.offlineSyncError }}</span>
        <button class="underline hover:no-underline" @click="retryOfflineSync">Retry</button>
      </div>
      <div class="flex flex-1 overflow-hidden relative">
        <!-- Left panel -->
        <div
          data-test="left-panel"
          :class="[
            'border-r border-border shrink-0 h-full flex-col relative',
            leftPanelDocked ? 'flex' : 'hidden',
          ]"
          :style="leftPanelStyle"
        >
          <LeftPanelContent
            :expanded-modules="panelStore.expandedModuleIds"
            :selected-rule="selectedRule"
            :pinned="appSettings.sidebarPinned"
            :focus-target="leftPanelDocked"
            :get-module-rules="getModuleRules"
            :build-top-level-rules="buildTopLevelRules"
            @toggle-module="toggleModule"
            @select="selectRule"
            @toggle-pin="togglePin"
          />
          <!-- Left panel resize handle. `touch-none` keeps the browser's touch
               panning from taking over the horizontal drag; it is scoped to the
               handle so content scrolling is unaffected. -->
          <div
            data-test="left-panel-resize"
            class="absolute top-0 right-0 w-1 h-full cursor-ew-resize touch-none hover:bg-primary/30 transition-colors z-10"
            :class="leftDragging ? 'bg-primary/40' : ''"
            @pointerdown="onLeftDragStart"
          />
        </div>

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
                    <button
                      v-for="rule in contentStore.flatRootRules"
                      :key="rule.id"
                      class="w-full flex items-baseline gap-3 py-1 rounded-md hover:bg-muted/40 transition-colors text-left group"
                      @click="selectRule(rule)"
                    >
                      <span
                        class="font-mono text-sm text-primary font-semibold shrink-0 w-16 text-right"
                      >
                        {{ rule.number }}
                      </span>
                      <span
                        class="text-foreground/90 text-sm group-hover:text-foreground transition-colors flex-1 min-w-0"
                      >
                        <!-- eslint-disable-next-line vue/no-v-html -->
                        <span
                          :data-rule-context="rule.module_id"
                          v-html="
                            renderContent(rule.title, {
                              ruleLinkState: contentStore.ruleReferenceState,
                              ruleContext: rule.module_id,
                            })
                          "
                        />
                      </span>
                      <VersionStatusBadge :module-id="rule.module_id" show-details />
                    </button>
                  </template>
                  <template v-else>
                    <template v-for="mod in contentStore.activeModules" :key="mod.id">
                      <div v-if="buildTopLevelRules(getModuleRules(mod)).length > 0" class="mb-8">
                        <h2
                          class="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3"
                        >
                          {{ mod.name }}
                        </h2>
                        <button
                          v-for="rule in buildTopLevelRules(getModuleRules(mod))"
                          :key="rule.id"
                          class="w-full flex items-baseline gap-3 py-1 rounded-md hover:bg-muted/40 transition-colors text-left group"
                          @click="selectRule(rule)"
                        >
                          <span
                            class="font-mono text-sm text-primary font-semibold shrink-0 w-16 text-right"
                          >
                            {{ rule.number }}
                          </span>
                          <span
                            class="text-foreground/90 text-sm group-hover:text-foreground transition-colors"
                          >
                            <!-- eslint-disable-next-line vue/no-v-html -->
                            <span
                              :data-rule-context="rule.module_id"
                              v-html="
                                renderContent(rule.title, {
                                  ruleLinkState: contentStore.ruleReferenceState,
                                  ruleContext: rule.module_id,
                                })
                              "
                            />
                          </span>
                        </button>
                      </div>
                    </template>
                  </template>
                </template>
              </div>
            </RouterView>
          </div>
        </div>

        <!-- Responsive Sequence of Play placeholder (right panel above 1500px,
             full-screen modal at 1500px or narrower). -->
        <SopPlaceholder />

        <!-- Legacy Sequence of Play viewer, retained for the deferred viewer work -->
        <SopModal />
      </div>
    </div>
  </div>
</template>
