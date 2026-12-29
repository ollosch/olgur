import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTankToolStore } from '@/stores/tankTool'

describe('tank tool session store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('starts on the reference view with empty unified calculator state', () => {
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
      targetType: 'vehicle',
      targetSize: 0,
      range: 6,
      ammo: 'AP',
      profile: {
        caliberMm: 0,
        barrel: null,
        gunType: 'nt',
        stabilized: false,
        weaponKind: 'gun',
        thColor: null,
      },
      conditions: expect.objectContaining({
        firingStatus: 'normal',
        boundingMpSpent: 'gt3',
        buttonedUp: false,
        targetMoving: false,
        defensiveFirstFire: false,
        targetMpSpent: 'other',
        hullDown: false,
        tem: 0,
        hindrance: 0,
        leadership: 0,
      }),
      includeToHit: false,
    })
    expect(store.calculator.includeToHit).toBe(false)
    expect(store.calculator).not.toHaveProperty('ammoOverride')
    expect(store.calculator.conditions).not.toHaveProperty('sameHex')
    expect(store.calculator.conditions).not.toHaveProperty('targetImmobilized')

    const conditionFields = [
      'overstacked',
      'encircled',
      'cx',
      'spottedFire',
      'bypassTcaChange',
      'bypassTcaEqual',
      'stun',
      'firerInOceanHeavySurf',
      'vsOverstackedPersonnel',
      'vsMotorcyclist',
      'vsCavalry',
      'aerialUpperCliffCave',
      'vsWadingVehicle',
      'targetInOceanHeavySurf',
    ] as const
    for (const field of conditionFields) {
      expect(store.calculator.conditions[field]).toBe(false)
    }
    expect(store.calculator.conditions.leadership).toBe(0)
  })

  it('does not expose legacy tab, kill-matrix, or to-hit store state or actions', () => {
    const store = useTankToolStore()

    for (const legacy of ['activeTab', 'killMatrix', 'toHit', 'setActiveTab']) {
      expect(store).not.toHaveProperty(legacy)
      expect(store.$state).not.toHaveProperty(legacy)
    }
  })

  it('tracks the active view and unified calculator state without touching storage', () => {
    const store = useTankToolStore()

    store.setActiveView('calculator')
    store.calculator.includeToHit = true
    store.reference.searchQuery = 'panther'
    store.reference.typeFilter = 'vehicle'
    store.reference.nation = 'German'
    store.reference.selectedUnitId = 'core-panther'
    store.calculator.attackerId = 'core-panther'
    store.calculator.targetId = 'core-t34'
    store.calculator.range = 12
    store.calculator.ammo = 'APCR'
    store.calculator.profile.caliberMm = 75
    store.calculator.profile.thColor = 'red'
    store.calculator.conditions.hullDown = true
    store.calculator.conditions.buttonedUp = true

    expect(store.activeView).toBe('calculator')
    expect(store.reference.searchQuery).toBe('panther')
    expect(store.calculator.ammo).toBe('APCR')
    expect(store.calculator.profile.thColor).toBe('red')
    expect(store.calculator.includeToHit).toBe(true)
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
    store.calculator.profile.caliberMm = 75
    store.calculator.profile.barrel = 'long'
    store.calculator.profile.thColor = 'black'
    store.calculator.conditions.targetMoving = true
    store.calculator.conditions.defensiveFirstFire = true
    store.calculator.includeToHit = true

    store.setActiveView('reference')
    expect(store.calculator).toMatchObject({
      attackerId: 'v-panther',
      targetId: 'v-t34',
      range: 13,
      ammo: 'APCR',
      includeToHit: true,
    })
    expect(store.calculator.conditions.targetMoving).toBe(true)
    expect(store.calculator.profile.caliberMm).toBe(75)

    store.setActiveView('calculator')
    expect(store.calculator.includeToHit).toBe(true)
    expect(store.calculator.conditions.defensiveFirstFire).toBe(true)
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
    store.calculator.includeToHit = true
    store.calculator.profile.caliberMm = 88
    store.calculator.profile.barrel = 'long'
    store.calculator.profile.gunType = 't'
    store.calculator.profile.stabilized = true
    store.calculator.profile.weaponKind = 'mg'
    store.calculator.profile.thColor = 'black'
    store.calculator.targetType = 'area'
    store.calculator.targetSize = 1
    store.calculator.conditions.targetMoving = true
    store.calculator.conditions.defensiveFirstFire = true
    store.calculator.conditions.tem = 2
    store.calculator.conditions.overstacked = true
    store.calculator.conditions.bypassTcaEqual = true
    store.calculator.conditions.vsCavalry = true
    store.calculator.conditions.concealed = true
    store.calculator.conditions.spottedFire = true
    store.calculator.conditions.leadership = -2
    store.calculator.conditions.stun = true
    store.calculator.conditions.aerialUpperCliffCave = true
    store.calculator.conditions.targetInOceanHeavySurf = true

    store.reset()

    expect(store.activeView).toBe('reference')
    expect(store.reference).toEqual({
      searchQuery: '',
      typeFilter: null,
      nation: null,
      selectedUnitId: null,
    })
    expect(store.calculator).toMatchObject({
      attackerId: null,
      targetId: null,
      targetType: 'vehicle',
      targetSize: 0,
      range: 6,
      ammo: 'AP',
      includeToHit: false,
      profile: {
        caliberMm: 0,
        barrel: null,
        gunType: 'nt',
        stabilized: false,
        weaponKind: 'gun',
        thColor: null,
      },
    })
    expect(store.calculator.conditions).toMatchObject({
      firingStatus: 'normal',
      boundingMpSpent: 'gt3',
      targetMoving: false,
      defensiveFirstFire: false,
      targetMpSpent: 'other',
      tem: 0,
      hindrance: 0,
      leadership: 0,
      hullDown: false,
      concealed: false,
    })
    for (const field of [
      'overstacked',
      'bypassTcaEqual',
      'vsCavalry',
      'spottedFire',
      'stun',
      'aerialUpperCliffCave',
      'targetInOceanHeavySurf',
    ] as const) {
      expect(store.calculator.conditions[field]).toBe(false)
    }
  })
})
