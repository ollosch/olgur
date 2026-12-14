import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'

/**
 * SOP viewer state lives in a store so reopening the surface reads the same
 * state object instead of destroying per-SOP search/expand state.
 */
describe('SOP viewer state persistence', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('SOP search and expand state is stable across reopen', () => {
    const panel = useGameDataPanelStore()

    const state = panel.getSopState('sop-1')
    state.searchQuery = 'night'
    state.expandedSections.add('phase:rally')
    state.expandedSections.add('pre-game')
    state.expandedGroups.add('terrain')

    // Reopen reads the same backing state object, mutations intact.
    const reopened = panel.getSopState('sop-1')
    expect(reopened).toBe(state)
    expect(reopened.searchQuery).toBe('night')
    expect(reopened.expandedSections.has('phase:rally')).toBe(true)
    expect(reopened.expandedSections.has('pre-game')).toBe(true)
    expect(reopened.expandedGroups.has('terrain')).toBe(true)
  })
})
