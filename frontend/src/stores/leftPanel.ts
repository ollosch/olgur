import { computed, onScopeDispose, ref } from 'vue'
import { defineStore } from 'pinia'
import { useMediaQuery } from '@vueuse/core'
import { useAppSettingsStore } from '@/stores/appSettings'
import { loadNumber } from '@/lib/storage'
import { LEFT_PANEL_DOCK_QUERY } from '@/lib/utils'

export type PanelTab = 'tree' | 'index' | 'bookmarks' | 'history'
export type LeftPanelSurface = 'docked' | 'overlay'

const RULE_HIGHLIGHT_MS = 2000

export const useLeftPanelStore = defineStore('leftPanel', () => {
  const appSettings = useAppSettingsStore()
  const activeTab = ref<PanelTab>('tree')
  // Session-local open state. A pinned panel starts open on mount/reload;
  // closing it does not clear the persisted pin preference.
  const open = ref(appSettings.sidebarPinned)

  /**
   * Remembered panel width shared by the docked and overlay surfaces. The
   * resize composable updates this ref and persists it on drag end.
   */
  const panelWidth = ref(loadNumber('panel-left-width', 288))

  const isWideViewport = useMediaQuery(LEFT_PANEL_DOCK_QUERY)
  const pinned = computed(() => appSettings.sidebarPinned)
  const docked = computed(() => pinned.value || isWideViewport.value)
  const surface = computed<LeftPanelSurface>(() => (docked.value ? 'docked' : 'overlay'))

  /** Module accordion state — which module sections are expanded in the tree */
  const expandedModuleIds = ref<Set<string>>(new Set())

  /** Rule node state — which rule nodes are expanded in the tree */
  const expandedRuleIds = ref<Set<string>>(new Set())

  /** Remembered Tree scroll offset, shared by the docked and overlay surfaces. */
  const treeScrollTop = ref(0)

  /**
   * When set, the tree tab should scroll to and focus the node with this rule ID.
   * Consumers clear this after focusing.
   */
  const pendingFocusRuleId = ref<string | null>(null)

  /**
   * Incremented each time the `t` shortcut fires. Watched by SystemView to
   * expand ancestors of the selected rule before setting pendingFocusRuleId.
   */
  const treeActivatedTick = ref(0)

  /**
   * When set, the next tree activation should reveal this specific rule (rather
   * than the currently selected rule). Set by the "Show in tree" button and
   * cleared by SystemView once consumed.
   */
  const revealRuleId = ref<string | null>(null)

  /** Rule node temporarily flashed in the tree after "Show in tree". */
  const highlightedRuleId = ref<string | null>(null)
  let highlightTimer: ReturnType<typeof setTimeout> | null = null

  function highlightRule(ruleId: string): void {
    highlightedRuleId.value = ruleId
    if (highlightTimer !== null) clearTimeout(highlightTimer)
    highlightTimer = setTimeout(() => {
      highlightedRuleId.value = null
      highlightTimer = null
    }, RULE_HIGHLIGHT_MS)
  }

  onScopeDispose(() => {
    if (highlightTimer !== null) clearTimeout(highlightTimer)
  })

  function toggleModule(moduleId: string): void {
    if (expandedModuleIds.value.has(moduleId)) {
      expandedModuleIds.value.delete(moduleId)
    } else {
      expandedModuleIds.value.add(moduleId)
    }
  }

  function togglePin(): void {
    appSettings.sidebarPinned = !appSettings.sidebarPinned
  }

  function close(): void {
    open.value = false
  }

  /**
   * Toggle the panel from the top-bar button. Closing a pinned panel also
   * unpins it, so reopening returns to the hovering overlay on narrow screens
   * (and still reopens docked on wide screens).
   */
  function toggleOpen(): void {
    if (open.value) {
      open.value = false
      appSettings.sidebarPinned = false
    } else {
      open.value = true
    }
  }

  function openToTab(tab: PanelTab): void {
    activeTab.value = tab
    open.value = true
  }

  /**
   * Open a tab, or close the panel when that tab is already open and visible.
   * Returns true when the panel was opened or switched, false when it closed.
   */
  function toggleTab(tab: PanelTab): boolean {
    if (open.value && activeTab.value === tab) {
      open.value = false
      return false
    }
    openToTab(tab)
    return true
  }

  /** Close the narrow-screen overlay after navigating, leaving a docked panel open. */
  function closeOverlay(): void {
    if (!docked.value) open.value = false
  }

  return {
    activeTab,
    open,
    panelWidth,
    pinned,
    docked,
    surface,
    expandedModuleIds,
    expandedRuleIds,
    treeScrollTop,
    pendingFocusRuleId,
    treeActivatedTick,
    revealRuleId,
    highlightedRuleId,
    highlightRule,
    toggleModule,
    togglePin,
    close,
    toggleOpen,
    openToTab,
    toggleTab,
    closeOverlay,
  }
})
