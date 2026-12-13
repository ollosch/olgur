<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch, nextTick } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useHistoryStore } from '@/stores/history'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useProofreadStore } from '@/stores/proofread'
import { useReaderSessionStore, type ReaderSessionHandle } from '@/stores/readerSession'
import { useSystemStore } from '@/stores/system'
import { useSopPlaceholderStore } from '@/stores/sopPlaceholder'
import { useRuleDelegation } from '@/composables/useRuleDelegation'
import { useLeftPanelResize } from '@/composables/useLeftPanelResize'
import { useOnline } from '@/composables/useOnline'
import { useInteractionStore } from '@/stores/interaction'
import { requestLeaveSystemConfirmation } from '@/composables/useLeaveSystemConfirm'
import { isCancellation } from '@/lib/http'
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
const readerSession = useReaderSessionStore()
const sopPlaceholderStore = useSopPlaceholderStore()

const systemId = computed(() => route.params['systemId'] as string)

// The opening state belongs to the active reader session; a superseded load
// can never clear or overwrite the spinner of the System that replaced it.
const loading = computed((): boolean => readerSession.loading)

const { offline } = useOnline()

/** Rethrow a real failure; a deliberate abort belongs to the new session. */
function reportUnhandledError(error: unknown): void {
  if (!isCancellation(error)) throw error
}

/** Signed-out readers use the same device-local capabilities as offline ones. */
const signedOutReader = computed((): boolean => !authStore.user)
const deviceLocalReader = computed((): boolean => offline.value || signedOutReader.value)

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
  // Opening a System aborts the previous System's in-flight requests before
  // any new work starts. The session identity is the only load token.
  const session = readerSession.begin(id)

  const previousId = systemStore.currentSystem?.id
  const sameSystem = previousId === id

  // Genuinely switching to a different system: unload the previous one so
  // its rule-browsing history doesn't leak into the new context. Merely
  // passing through HomeView and back to the *same* system must not clear it.
  if (!sameSystem && previousId) {
    historyStore.clearSystem(previousId)
    proofreadStore.clear()
    contentStore.clear()
  }

  // Local-first: a complete device copy is shown before any network work.
  // Keep an already-loaded same-system context (including a Live/Draft session)
  // instead of replacing it with the cached read-only projection.
  let copyAvailable = sameSystem && contentStore.hasLoadedContent()
  let loadedFromDevice = false
  if (!copyAvailable) {
    copyAvailable = await contentStore.loadDeviceCopy(id, session)
    if (!readerSession.isCurrent(session)) return
    loadedFromDevice = copyAvailable
  }

  if (copyAvailable) {
    contentStore.beginReaderSession()
    for (const module of contentStore.activeModules) panelStore.expandedModuleIds.add(module.id)
    if (loadedFromDevice) contentStore.markDeviceCopyStale()
    readerSession.markLoaded(session)
  }

  // A signed-out or offline reader never requests new content or versions.
  if (deviceLocalReader.value) {
    contentStore.clearOfflineSyncError()
    if (!copyAvailable) {
      await contentStore.fetchManifest(id, session)
      if (!readerSession.isCurrent(session)) return
      readerSession.markLoaded(session)
    }
    return
  }

  if (copyAvailable) {
    // The reader is already usable from the device copy; check for and apply a
    // newer release in the background.
    void refreshFromServer(id, true, session).catch(reportUnhandledError)
  } else {
    await refreshFromServer(id, false, session)
  }
}

/**
 * Fetch server metadata and content for the open System. On a first visit the
 * caller waits for the readable Modules; when a device copy is already shown,
 * the refresh runs in the background and only adopts the new copy after it has
 * been stored successfully, so a failure leaves the open reader untouched.
 */
async function refreshFromServer(
  id: string,
  hadDeviceCopy: boolean,
  session: ReaderSessionHandle,
): Promise<void> {
  if (!readerSession.isCurrent(session)) return

  await systemStore.enterSystem(id)
  if (!readerSession.isCurrent(session)) return
  if (deviceLocalReader.value) {
    // The connection or account changed while metadata was in flight. Do not
    // start content downloads for a signed-out or offline reader.
    readerSession.markLoaded(session)
    return
  }
  contentStore.beginReaderSession()
  await contentStore.fetchManifest(id, session)
  if (!readerSession.isCurrent(session)) return
  if (deviceLocalReader.value) {
    readerSession.markLoaded(session)
    return
  }

  // Restore the saved source, or choose the only available one, before content
  // is loaded. A later delayed response cannot flip an already-open source.
  contentStore.initializeSourceMode()

  // A first visit with no device copy and no server System must not leave the
  // reader stuck on its loading state; a failed manifest already set the error.
  if (systemStore.currentSystem?.id !== id) {
    if (!hadDeviceCopy) readerSession.markLoaded(session)
    return
  }

  if (!hadDeviceCopy) {
    const loaded = await contentStore.fetchMissingModules(id, contentStore.readableModules)
    if (!readerSession.isCurrent(session)) return
    for (const module of loaded) panelStore.expandedModuleIds.add(module.id)
    readerSession.markLoaded(session)
    await fetchProofreadStatus(id)
    if (!readerSession.isCurrent(session)) return
    // Maintain the device copy without blocking the first read.
    void contentStore.syncOfflineCopy(id, session)
    return
  }

  const outcome = await contentStore.syncOfflineCopy(id, session)
  if (!readerSession.isCurrent(session)) return
  if (outcome === 'pinned' || outcome === 'up-to-date') {
    await contentStore.reloadReleasedContent(id, session)
    if (!readerSession.isCurrent(session)) return
  }
  await fetchProofreadStatus(id)
}

async function fetchProofreadStatus(id: string): Promise<void> {
  if (!proofreadStore.canProofread) return
  await proofreadStore.fetchStatus(id)
}

// Explicit Retry for a failed content load may re-enter the open System and
// retry missing content. This never runs on reconnect by itself.
async function retryContentLoad(): Promise<void> {
  const id = systemId.value
  const session = readerSession.ensure(id)

  // A signed-out reader keeps the same device-local capability after retrying.
  if (signedOutReader.value) {
    await contentStore.fetchManifest(id, session)
    if (!readerSession.isCurrent(session)) return
    await contentStore.fetchMissingModules(id, contentStore.readableModules)
    return
  }

  try {
    const preserveLiveDraft = contentStore.liveSessionActive && contentStore.viewMode === 'draft'
    await systemStore.enterSystem(id)
    if (!readerSession.isCurrent(session)) return
    if (deviceLocalReader.value) return
    contentStore.beginReaderSession()
    await contentStore.fetchManifest(id, session)
    if (!readerSession.isCurrent(session)) return
    if (deviceLocalReader.value) return
    if (!preserveLiveDraft) contentStore.initializeSourceMode()
    if (preserveLiveDraft) {
      await contentStore.fetchMissingModules(id, contentStore.readableModules)
      void contentStore.syncOfflineCopy(id, session)
    } else {
      const outcome = await contentStore.syncOfflineCopy(id, session)
      if (!readerSession.isCurrent(session)) return
      if (outcome === 'pinned' || outcome === 'up-to-date') {
        await contentStore.reloadReleasedContent(id, session)
        if (!readerSession.isCurrent(session)) return
      }
    }
    await fetchProofreadStatus(id)
  } catch (error) {
    // A failed retry leaves cached content and the failure banner in place.
    if (isCancellation(error)) return
  }
}

// Explicit Retry for a failed refresh may check and adopt a newer release.
// Reconnect alone does not: it checks no versions, fetches no content, and keeps
// the open reader (including a Live editor) untouched. A version check runs
// when a System is explicitly loaded or reopened.
async function retryOfflineSync(): Promise<void> {
  const id = systemId.value
  const session = readerSession.ensure(id)
  const wasStale = contentStore.deviceCopyStale
  contentStore.clearOfflineSyncError()
  if (wasStale) contentStore.markDeviceCopyStale()
  const outcome = await contentStore.syncOfflineCopy(id, session)
  if (!readerSession.isCurrent(session)) return
  if (outcome === 'pinned' || outcome === 'up-to-date') {
    await contentStore.reloadReleasedContent(id, session)
  }
}

onMounted(() => {
  void loadSystem(systemId.value)
})

onBeforeUnmount(() => {
  // Abort pending loads once the reader has been left. This only invalidates
  // the session; the loaded System, reader context, and device cache are
  // preserved for a same-System reopen.
  readerSession.end()
  contentStore.setLocalReader(false)
})

// Handle direct URL navigation between different systems
watch(systemId, (newId) => void loadSystem(newId))

// Re-fetch content when the "currently played" module selection changes so the
// composed view (TOC, tree, SOP) reflects the newly scoped active modules.
watch(
  () => contentStore.selectedModuleId,
  async () => {
    if (loading.value) return
    const id = systemId.value
    const session = readerSession.currentFor(id)
    if (!session || systemStore.currentSystem?.id !== id) return
    const loaded = await contentStore.fetchMissingModules(id, contentStore.activeModules)
    if (!readerSession.isCurrent(session)) return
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
        <button class="underline hover:no-underline" @click="retryContentLoad">Retry</button>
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
        v-if="contentStore.liveAccessUnverified"
        data-test="live-access-unverified"
        class="shrink-0 flex items-center gap-2 border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-400"
      >
        <span>
          Showing the Draft copy saved on this device. Your account cannot currently verify Live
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
