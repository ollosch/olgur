import { onMounted, onUnmounted } from 'vue'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useMembershipStore } from '@/stores/membership'
import { useShortcutStore } from '@/stores/shortcut'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useSystemStore } from '@/stores/system'
import { useSearchToolRegistry } from '@/composables/useSearchToolRegistry'
import { isTerrainChartAvailableSystem } from '@/tools/terrain-chart/lib/terrainChart'
import type { QuickslotBinding, QuickslotDigit } from '@/types/domain'

export function useGlobalShortcuts(): void {
  const shortcutStore = useShortcutStore()
  const panelStore = useLeftPanelStore()
  const contentStore = useContentStore()
  const gameDataPanel = useGameDataPanelStore()
  const membershipStore = useMembershipStore()
  const systemStore = useSystemStore()
  const searchRegistry = useSearchToolRegistry()

  function isFocusInInput(): boolean {
    const el = document.activeElement
    if (!el) return false
    const tag = el.tagName.toLowerCase()
    return tag === 'input' || tag === 'textarea' || (el as HTMLElement).isContentEditable
  }

  function toggleTree(): void {
    if (panelStore.toggleTab('tree')) panelStore.treeActivatedTick++
  }

  function dispatchToolQuickslot(toolId: string): boolean {
    switch (toolId) {
      case 'tables':
        if (contentStore.activeTables.length === 0) return false
        gameDataPanel.toggleTable(contentStore.activeTables[0]?.id ?? null)
        return true
      case 'sop':
        if (!contentStore.activeSop) return false
        gameDataPanel.toggleSop()
        return true
      case 'terrain-chart':
        if (!isTerrainChartAvailableSystem(systemStore.currentSystem?.slug)) return false
        gameDataPanel.toggleTerrainChart()
        return true
      case 'tank':
        if (!contentStore.hasTankData) return false
        gameDataPanel.toggleTankTool()
        return true
      default:
        return false
    }
  }

  function dispatchTableQuickslot(slug: string): boolean {
    const table = contentStore.activeTables.find((candidate) => candidate.slug === slug)
    if (!table) return false
    if (gameDataPanel.tableOpen && gameDataPanel.selectedTableId === table.id) {
      gameDataPanel.closeTable()
      return true
    }
    gameDataPanel.openTable(table.id)
    return true
  }

  function dispatchQuickslot(digit: string): boolean {
    const binding = membershipStore.membership?.config?.quickslots?.[digit as QuickslotDigit]
    if (!binding) return false
    const candidate = binding as Partial<QuickslotBinding>
    if (typeof candidate.target !== 'string' || candidate.target === '') return false
    if (candidate.type === 'tool') return dispatchToolQuickslot(candidate.target)
    if (candidate.type === 'table') return dispatchTableQuickslot(candidate.target)
    return false
  }

  function isDigitKey(key: string): boolean {
    return key.length === 1 && key >= '0' && key <= '9'
  }

  function onKeyDown(e: KeyboardEvent): void {
    // Ctrl/Cmd+K — open Super Search in all scope
    if (e.key === 'k' && (e.ctrlKey || e.metaKey)) {
      if (isFocusInInput()) return
      if (shortcutStore.modalCount > 0) return
      e.preventDefault()
      shortcutStore.openSearch('all')
      return
    }

    // Escape — close overlay
    if (e.key === 'Escape' && shortcutStore.overlayOpen) {
      shortcutStore.overlayOpen = false
      return
    }

    // Single-key shortcuts — suppressed in input or when any modifier is held
    if (isFocusInInput()) return
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return

    // `s` may close the SOP's own full-screen modal; other modals still block it.
    if (e.key === 's') {
      const blockedByOtherModal =
        shortcutStore.modalCount > (gameDataPanel.sopModalOpen ? 1 : 0)
      if (shortcutStore.overlayOpen || blockedByOtherModal) return
      e.preventDefault()
      if (contentStore.activeSop) gameDataPanel.toggleSop()
      return
    }

    if (shortcutStore.modalCount > 0) return

    // Quickslots stay blocked while Super Search is open, like panel shortcuts.
    if (isDigitKey(e.key)) {
      if (shortcutStore.overlayOpen) return
      if (dispatchQuickslot(e.key)) e.preventDefault()
      return
    }

    // Scope shortcuts may switch an already-open overlay's scope.
    switch (e.key) {
      case 'f':
        e.preventDefault()
        shortcutStore.openSearch('all')
        break
      case 'i':
        e.preventDefault()
        shortcutStore.openSearch('index')
        break
      case 't':
        e.preventDefault()
        shortcutStore.openSearch('tables-tools')
        break
      case 'u':
        if (!searchRegistry.availableIntents().includes('units')) return
        e.preventDefault()
        shortcutStore.openSearch('units')
        break
      // Panel shortcuts stay blocked while the search overlay is open.
      case 'b':
      case 'c':
      case 'h':
        if (shortcutStore.overlayOpen) return
        e.preventDefault()
        if (e.key === 'b') panelStore.toggleTab('bookmarks')
        else if (e.key === 'c') toggleTree()
        else panelStore.toggleTab('history')
        break
    }
  }

  onMounted(() => document.addEventListener('keydown', onKeyDown))
  onUnmounted(() => document.removeEventListener('keydown', onKeyDown))
}
