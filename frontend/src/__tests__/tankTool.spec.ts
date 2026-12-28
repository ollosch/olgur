import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTankToolStore } from '@/stores/tankTool'

describe('tank tool session store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('starts on the reference tab with empty reference, kill matrix, and To Hit state', () => {
    const store = useTankToolStore()

    expect(store.activeTab).toBe('reference')
    expect(store.reference).toEqual({
      searchQuery: '',
      typeFilter: 'all',
      nation: null,
      selectedUnitId: null,
    })

    expect(store.killMatrix.attackerId).toBeNull()
    expect(store.killMatrix.targetId).toBeNull()
    expect(store.killMatrix.range).toBe(0)
    expect(store.killMatrix.ammo).toBe('AP')
    expect(store.killMatrix.conditions.firingStatus).toBe('normal')
    expect(store.killMatrix.conditions.boundingMpSpent).toBe('gt3')
    expect(store.killMatrix.conditions.buttonedUp).toBe(false)
    expect(store.killMatrix.conditions.targetMoving).toBe(false)
    expect(store.killMatrix.conditions.hullDown).toBe(false)
    expect(store.killMatrix.conditions.tem).toBe(0)
    expect(store.killMatrix.conditions.hindrance).toBe(0)

    expect(store.toHit.profile).toEqual({
      attackerId: null,
      caliberMm: 0,
      barrel: null,
      gunType: 'nt',
      stabilized: false,
      weaponKind: 'gun',
      ammo: 'AP',
      thColor: null,
    })
    expect(store.toHit.targetId).toBeNull()
    expect(store.toHit.targetType).toBe('vehicle')
    expect(store.toHit.targetSize).toBe(0)
    expect(store.toHit.range).toBe(0)
    expect(store.toHit.conditions.firingStatus).toBe('normal')
    expect(store.toHit.conditions.boundingMpSpent).toBe('gt3')

    const newFields = [
      'overstacked',
      'encircled',
      'cx',
      'spottedFire',
      'bypassTcaChange',
      'bypassTcaEqual',
      'stun',
      'firerInOceanHeavySurf',
      'leadership',
      'vsOverstackedPersonnel',
      'vsMotorcyclist',
      'vsCavalry',
      'aerialUpperCliffCave',
      'vsWadingVehicle',
      'targetInOceanHeavySurf',
    ] as const
    for (const field of newFields) {
      expect(store.killMatrix.conditions[field]).toBe(false)
      expect(store.toHit.conditions[field]).toBe(false)
    }
  })

  it('tracks the active tab and session state without touching storage', () => {
    const store = useTankToolStore()

    store.setActiveTab('kill-matrix')
    store.reference.searchQuery = 'panther'
    store.reference.typeFilter = 'vehicle'
    store.reference.nation = 'German'
    store.reference.selectedUnitId = 'core-panther'
    store.killMatrix.attackerId = 'core-panther'
    store.killMatrix.targetId = 'core-t34'
    store.killMatrix.range = 12
    store.killMatrix.ammo = 'APCR'
    store.killMatrix.conditions.hullDown = true
    store.toHit.profile.attackerId = 'core-88'
    store.toHit.profile.ammo = 'HEAT'
    store.toHit.profile.thColor = 'red'
    store.toHit.range = 6
    store.toHit.conditions.buttonedUp = true

    expect(store.activeTab).toBe('kill-matrix')
    expect(store.reference.searchQuery).toBe('panther')
    expect(store.killMatrix.ammo).toBe('APCR')
    expect(store.toHit.profile.thColor).toBe('red')
    expect(localStorage.length).toBe(0)
  })

  it('resets every section back to its defaults', () => {
    const store = useTankToolStore()
    store.setActiveTab('to-hit')
    store.reference.searchQuery = 'panther'
    store.reference.typeFilter = 'ordnance'
    store.reference.nation = 'German'
    store.reference.selectedUnitId = 'core-panther'
    store.killMatrix.attackerId = 'core-panther'
    store.killMatrix.targetId = 'core-t34'
    store.killMatrix.range = 12
    store.killMatrix.ammo = 'HEAT'
    store.killMatrix.conditions.targetMoving = true
    store.killMatrix.conditions.tem = 2
    store.killMatrix.conditions.overstacked = true
    store.killMatrix.conditions.bypassTcaEqual = true
    store.killMatrix.conditions.vsCavalry = true
    store.toHit.profile.attackerId = 'core-88'
    store.toHit.profile.caliberMm = 88
    store.toHit.profile.thColor = 'black'
    store.toHit.targetId = 'core-t34'
    store.toHit.targetType = 'area'
    store.toHit.targetSize = 1
    store.toHit.range = 8
    store.toHit.conditions.concealed = true
    store.toHit.conditions.spottedFire = true
    store.toHit.conditions.stun = true
    store.toHit.conditions.aerialUpperCliffCave = true
    store.toHit.conditions.targetInOceanHeavySurf = true

    store.reset()

    expect(store.activeTab).toBe('reference')
    expect(store.reference).toEqual({
      searchQuery: '',
      typeFilter: 'all',
      nation: null,
      selectedUnitId: null,
    })
    expect(store.killMatrix.attackerId).toBeNull()
    expect(store.killMatrix.targetId).toBeNull()
    expect(store.killMatrix.range).toBe(0)
    expect(store.killMatrix.ammo).toBe('AP')
    expect(store.killMatrix.conditions.targetMoving).toBe(false)
    expect(store.killMatrix.conditions.tem).toBe(0)
    expect(store.toHit.profile).toEqual({
      attackerId: null,
      caliberMm: 0,
      barrel: null,
      gunType: 'nt',
      stabilized: false,
      weaponKind: 'gun',
      ammo: 'AP',
      thColor: null,
    })
    expect(store.toHit.targetId).toBeNull()
    expect(store.toHit.targetType).toBe('vehicle')
    expect(store.toHit.targetSize).toBe(0)
    expect(store.toHit.range).toBe(0)
    expect(store.toHit.conditions.concealed).toBe(false)
    for (const field of [
      'overstacked',
      'bypassTcaEqual',
      'vsCavalry',
      'spottedFire',
      'stun',
      'aerialUpperCliffCave',
      'targetInOceanHeavySurf',
    ] as const) {
      expect(store.killMatrix.conditions[field]).toBe(false)
      expect(store.toHit.conditions[field]).toBe(false)
    }
  })
})
