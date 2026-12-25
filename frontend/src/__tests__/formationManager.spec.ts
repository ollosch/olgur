import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useFormationManagerStore } from '@/stores/formationManager'
import { makeFormationRoster } from './helpers/formationFixtures'

describe('formation manager store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('initializes independent module working state from a roster and seeds formations in memory', () => {
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()

    store.ensureModuleState('mod1', roster)
    store.addFormation('mod1', roster, 'cca-4-arm-bde')

    const state = store.documentFor('mod1')
    expect(state?.version).toBe(1)
    expect(state?.sides[0]?.formations.map((formation) => formation.formationId)).toEqual([
      'cca-4-arm-bde',
    ])
    expect(state?.sides[0]?.formations[0]?.units.map((unit) => [unit.unitId, unit.steps])).toEqual([
      ['10-arm-inf-bn', 4],
      ['37-arm-bn', 3],
    ])
  })

  it('selects and clears a formation, and removes it from state', () => {
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    store.addFormation('mod1', roster, 'cca-4-arm-bde')

    store.selectFormation('mod1', 'missing')
    expect(store.selectedFormationIdFor('mod1')).toBeNull()

    store.selectFormation('mod1', 'cca-4-arm-bde')
    expect(store.selectedFormationIdFor('mod1')).toBe('cca-4-arm-bde')
    store.selectFormation('mod1', 'cca-4-arm-bde')
    expect(store.selectedFormationIdFor('mod1')).toBeNull()

    store.selectFormation('mod1', 'cca-4-arm-bde')
    store.removeFormation('mod1', 'cca-4-arm-bde')

    expect(store.selectedFormationIdFor('mod1')).toBeNull()
    expect(store.documentFor('mod1')?.sides[0]?.formations).toEqual([])
    expect(store.documentFor('mod1')?.sides[0]?.independents).toHaveLength(1)
  })

  it('scopes working state and selection separately by module id', () => {
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()

    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod2', roster, '11-pz-div')
    store.selectFormation('mod1', 'cca-4-arm-bde')

    expect(store.documentFor('mod1')?.sides[0]?.formations.map((f) => f.formationId)).toEqual([
      'cca-4-arm-bde',
    ])
    expect(store.documentFor('mod2')?.sides[1]?.formations.map((f) => f.formationId)).toEqual([
      '11-pz-div',
    ])
    expect(store.selectedFormationIdFor('mod1')).toBe('cca-4-arm-bde')
    expect(store.selectedFormationIdFor('mod2')).toBeNull()

    store.clearModule('mod1')
    expect(store.documentFor('mod1')).toBeNull()
    expect(store.documentFor('mod2')?.sides[1]?.formations).toHaveLength(1)

    store.clearAll()
    expect(store.documentFor('mod2')).toBeNull()
  })
})
