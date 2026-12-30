import { computed, onScopeDispose, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useScreenSizeStore } from '@/stores/screenSize'
import { loadNumber } from '@/lib/storage'
import { LEFT_PANEL_DEFAULT_WIDTH } from '@/lib/panelWidths'

export type PanelTab = 'tree' | 'index' | 'bookmarks' | 'history'
export type LeftPanelSurface = 'docked' | 'overlay'
export type LeftPanelVisibility = 'side' | 'hover' | 'hidden'

const RULE_HIGHLIGHT_MS = 2000

export const useLeftPanelStore = defineStore('leftPanel', () => {
  const appSettings = useAppSettingsStore()
  const screenSizeStore = useScreenSizeStore()
  const activeTab = ref<PanelTab>('tree')

  /**
   * Requested-open state. Large screens request the side panel open; small
   * screens request the hovering overlay closed. A pinned small-screen panel
   * stays docked regardless of this flag.
   */
  const panelOpen = ref(screenSizeStore.screenSize === 'large')

  /**
   * Remembered panel width shared by the docked and overlay surfaces. The
   * resize composable updates this ref and persists it on drag end.
   */
  const panelWidth = ref(loadNumber('panel-left-width', LEFT_PANEL_DEFAULT_WIDTH))

  const screenSize = computed(() => screenSizeStore.screenSize)
  const pinned = computed(() => appSettings.leftPanelPinned)

  /**
   * Derived visibility: small => pinned ? side panel : panelOpen ? hover : hidden;
   * large => panelOpen ? side panel : hidden.
   */
  const visibility = computed<LeftPanelVisibility>(() => {
    if (screenSize.value === 'large') return panelOpen.value ? 'side' : 'hidden'
    if (pinned.value) return 'side'
    return panelOpen.value ? 'hover' : 'hidden'
  })

  /** Surface consumed by the resize bounds (docked bounds vs overlay bounds). */
  const surface = computed<LeftPanelSurface>(() =>
    screenSize.value === 'small' && !pinned.value ? 'overlay' : 'docked',
  )

  watch(screenSize, (size) => {
    panelOpen.value = size === 'large'
  })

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
    appSettings.leftPanelPinned = !pinned.value
    // Both conversions stay visible: pinning keeps the overlay open as a side
    // panel, and unpinning converts a pinned side panel back to the overlay.
    panelOpen.value = true
  }

  function close(): void {
    panelOpen.value = false
  }

  function hideVisiblePanel(): void {
    panelOpen.value = false
    if (screenSize.value === 'small' && pinned.value) {
      appSettings.leftPanelPinned = false
    }
  }

  /**
   * Toggle the panel from the top-bar button. Large screens toggle the side
   * panel; small screens toggle the hover panel, and closing a pinned
   * small-screen side panel unpins it.
   */
  function toggleOpen(): void {
    if (visibility.value === 'hidden') {
      panelOpen.value = true
    } else {
      hideVisiblePanel()
    }
  }

  function openToTab(tab: PanelTab): void {
    activeTab.value = tab
    panelOpen.value = true
  }

  /**
   * Open a tab, or close the panel when that tab is already open and visible.
   * Returns true when the panel was opened or switched, false when it closed.
   */
  function toggleTab(tab: PanelTab): boolean {
    if (visibility.value !== 'hidden' && activeTab.value === tab) {
      hideVisiblePanel()
      return false
    }
    openToTab(tab)
    return true
  }

  /** Close only an unpinned overlay after navigating; docked panels stay open. */
  function closeOverlay(): void {
    if (surface.value === 'overlay') panelOpen.value = false
  }

  return {
    activeTab,
    panelOpen,
    screenSize,
    panelWidth,
    pinned,
    visibility,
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
