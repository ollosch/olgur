import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTankToolStore } from '@/tools/tank/store/tankTool'

describe('tank tool session store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('starts on the reference view with slim given-hit calculator state', () => {
    const store = useTankToolStore()

    expect(store.activeView).toBe('reference')
    expect(store.reference).toEqual({
      searchQuery: '',
      typeFilter: null,
      nation: null,
      selectedUnitId: null,
    })
    expect(store.calculator).toEqual({
      attackerId: null,
      targetId: null,
      range: 6,
      ammo: 'AP',
      hullDown: false,
    })
    for (const removed of [
      'includeToHit',
      'profile',
      'conditions',
      'targetType',
      'targetSize',
    ]) {
      expect(store.calculator).not.toHaveProperty(removed)
    }
  })

  it('does not expose legacy tab or To Hit store state or actions', () => {
    const store = useTankToolStore()

    for (const legacy of [
      'activeTab',
      'killMatrix',
      'toHit',
      'setActiveTab',
      'applyUnitProfileToCalculator',
      'enforceAreaConditions',
    ]) {
      expect(store).not.toHaveProperty(legacy)
      expect(store.$state).not.toHaveProperty(legacy)
    }
  })

  it('tracks the active view and calculator state without touching storage', () => {
    const store = useTankToolStore()

    store.setActiveView('calculator')
    store.reference.searchQuery = 'panther'
    store.reference.typeFilter = 'vehicle'
    store.reference.nation = 'German'
    store.reference.selectedUnitId = 'core-panther'
    store.calculator.attackerId = 'core-panther'
    store.calculator.targetId = 'core-t34'
    store.calculator.range = 12
    store.calculator.ammo = 'APCR'
    store.calculator.hullDown = true

    expect(store.activeView).toBe('calculator')
    expect(store.reference.searchQuery).toBe('panther')
    expect(store.calculator).toMatchObject({
      attackerId: 'core-panther',
      targetId: 'core-t34',
      range: 12,
      ammo: 'APCR',
      hullDown: true,
    })
    expect(localStorage.length).toBe(0)

    store.toggleCalculator()
    expect(store.activeView).toBe('reference')
    store.toggleCalculator()
    expect(store.activeView).toBe('calculator')
  })

  it('preserves calculator inputs when toggling Reference and Calculator views', () => {
    const store = useTankToolStore()
    store.calculator.attackerId = 'v-panther'
    store.calculator.targetId = 'v-t34'
    store.calculator.range = 13
    store.calculator.ammo = 'APCR'
    store.calculator.hullDown = true

    store.setActiveView('reference')
    expect(store.calculator).toMatchObject({
      attackerId: 'v-panther',
      targetId: 'v-t34',
      range: 13,
      ammo: 'APCR',
      hullDown: true,
    })

    store.setActiveView('calculator')
    expect(store.calculator.hullDown).toBe(true)
  })

  it('resets every section back to its defaults', () => {
    const store = useTankToolStore()
    store.setActiveView('calculator')
    store.reference.searchQuery = 'panther'
    store.reference.typeFilter = 'ordnance'
    store.reference.nation = 'German'
    store.reference.selectedUnitId = 'core-panther'
    store.calculator.attackerId = 'core-panther'
    store.calculator.targetId = 'core-t34'
    store.calculator.range = 12
    store.calculator.ammo = 'HEAT'
    store.calculator.hullDown = true

    store.reset()

    expect(store.activeView).toBe('reference')
    expect(store.reference).toEqual({
      searchQuery: '',
      typeFilter: null,
      nation: null,
      selectedUnitId: null,
    })
    expect(store.calculator).toEqual({
      attackerId: null,
      targetId: null,
      range: 6,
      ammo: 'AP',
      hullDown: false,
    })
  })
})
