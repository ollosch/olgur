import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useAppSettingsStore } from '@/stores/appSettings'
import { loadNumber } from '@/lib/storage'
import { isLeftPanelViewportDocked } from '@/lib/utils'

export type PanelTab = 'tree' | 'index' | 'bookmarks' | 'history' | 'proofread'

export const useLeftPanelStore = defineStore('leftPanel', () => {
  const appSettings = useAppSettingsStore()
  const activeTab = ref<PanelTab>('tree')
  const mobileOpen = ref(false)

  /**
   * Remembered panel width shared by the docked and overlay surfaces. The
   * resize composable updates this ref and persists it on drag end.
   */
  const panelWidth = ref(loadNumber('panel-left-width', 288))

  /** Module accordion state — which module sections are expanded in the tree */
  const expandedModuleIds = ref<Set<string>>(new Set())

  /** Rule node state — which rule nodes are expanded in the tree */
  const expandedRuleIds = ref<Set<string>>(new Set())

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

  function openToTab(tab: PanelTab): void {
    activeTab.value = tab
    if (!appSettings.sidebarPinned && !isLeftPanelViewportDocked()) {
      mobileOpen.value = true
    }
  }

  return {
    activeTab,
    mobileOpen,
    panelWidth,
    expandedModuleIds,
    expandedRuleIds,
    pendingFocusRuleId,
    treeActivatedTick,
    revealRuleId,
    openToTab,
  }
})
