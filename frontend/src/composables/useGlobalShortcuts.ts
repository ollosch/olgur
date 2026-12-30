import { onMounted, onUnmounted } from 'vue'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useShortcutStore } from '@/stores/shortcut'
import { useLeftPanelStore } from '@/stores/leftPanel'

export function useGlobalShortcuts(): void {
  const shortcutStore = useShortcutStore()
  const panelStore = useLeftPanelStore()
  const contentStore = useContentStore()
  const gameDataPanel = useGameDataPanelStore()

  function isFocusInInput(): boolean {
    const el = document.activeElement
    if (!el) return false
    const tag = el.tagName.toLowerCase()
    return tag === 'input' || tag === 'textarea' || (el as HTMLElement).isContentEditable
  }

  function onKeyDown(e: KeyboardEvent): void {
    // Ctrl+K — open overlay
    if (e.key === 'k' && (e.ctrlKey || e.metaKey)) {
      if (isFocusInInput()) return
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

    if (shortcutStore.shortcutsBlocked) return

    switch (e.key) {
      case 'f':
        e.preventDefault()
        shortcutStore.openSearch('all')
        break
      case 'i':
        e.preventDefault()
        shortcutStore.openSearch('index')
        break
      case 'b':
        e.preventDefault()
        panelStore.toggleTab('bookmarks')
        break
      case 'h':
        e.preventDefault()
        panelStore.toggleTab('history')
        break
      case 't':
        e.preventDefault()
        if (panelStore.toggleTab('tree')) panelStore.treeActivatedTick++
        break
    }
  }

  onMounted(() => document.addEventListener('keydown', onKeyDown))
  onUnmounted(() => document.removeEventListener('keydown', onKeyDown))
}
