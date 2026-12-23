import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { SopViewerState } from '@/types/sop'

function createSopViewerState(): SopViewerState {
  return {
    searchQuery: '',
    expandedSections: new Set(),
    expandedGroups: new Set(),
    scrollTop: 0,
  }
}

/**
 * Remembers each SOP viewer's session UI state (search, expanded sections,
 * expanded topic groups, and scroll offset) in memory, keyed by SOP id, so it
 * survives closing and reopening the surface but resets on reload. Also owns the
 * session-local SOP surface open state shared with the global `s` shortcut.
 */
export const useGameDataPanelStore = defineStore('gameDataPanel', () => {
  const sopStates = ref<Record<string, SopViewerState>>({})
  const sopOpen = ref(false)
  /** True while the SOP is open as the small-screen full-screen modal. */
  const sopModalOpen = ref(false)
  /** The session-local id of the Table open in the minimal table surface. */
  const openTableId = ref<string | null>(null)
  /** Shared Tables picker modal open state (toolbar button and search result). */
  const tablePickerOpen = ref(false)

  function getSopState(sopId: string): SopViewerState {
    if (!sopStates.value[sopId]) {
      sopStates.value[sopId] = createSopViewerState()
    }
    return sopStates.value[sopId]
  }

  /**
   * The shared tool surface shows one tool at a time: opening SOP replaces an
   * open Table, and opening a Table replaces an open SOP.
   */
  function toggleSop(): void {
    const next = !sopOpen.value
    sopOpen.value = next
    if (next) openTableId.value = null
  }

  function openSop(): void {
    sopOpen.value = true
    openTableId.value = null
  }

  function openTable(tableId: string): void {
    openTableId.value = tableId
    sopOpen.value = false
  }

  function closeTable(): void {
    openTableId.value = null
  }

  function openTablePicker(): void {
    tablePickerOpen.value = true
  }

  function closeTablePicker(): void {
    tablePickerOpen.value = false
  }

  function setTablePickerOpen(open: boolean): void {
    tablePickerOpen.value = open
  }

  return {
    sopStates,
    sopOpen,
    sopModalOpen,
    openTableId,
    tablePickerOpen,
    getSopState,
    toggleSop,
    openSop,
    openTable,
    closeTable,
    openTablePicker,
    closeTablePicker,
    setTablePickerOpen,
  }
})
