import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'

/**
 * SOP panel state lives in a store so reopening the viewer reads the same state
 * object instead of destroying per-record expand/search state.
 */
describe('SOP panel state persistence', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('SOP expand/search state is stable across reopen', () => {
    const panel = useGameDataPanelStore()

    const state = panel.getSopState('sop-1')
    state.searchQuery = 'night'
    state.expandedPhases.add('rally')
    state.preGameExpanded = true

    // Reopen reads the same backing state object, mutations intact.
    const reopened = panel.getSopState('sop-1')
    expect(reopened).toBe(state)
    expect(reopened.searchQuery).toBe('night')
    expect(reopened.expandedPhases.has('rally')).toBe(true)
    expect(reopened.preGameExpanded).toBe(true)
  })
})
