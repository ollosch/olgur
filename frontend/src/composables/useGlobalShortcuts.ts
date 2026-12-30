import { onMounted, onUnmounted } from 'vue'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useShortcutStore } from '@/stores/shortcut'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useSearchToolRegistry } from '@/composables/useSearchToolRegistry'

export function useGlobalShortcuts(): void {
  const shortcutStore = useShortcutStore()
  const panelStore = useLeftPanelStore()
  const contentStore = useContentStore()
  const gameDataPanel = useGameDataPanelStore()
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
