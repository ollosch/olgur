import { describe, expect, it } from 'vitest'
import {
  addFormationToState,
  adjustFormationUnitSteps,
  adjustIndependentUnitSteps,
  adjustSideUnassignedArtilleryPoints,
  assignArtilleryPointToFormation,
  assignIndependentUnitToFormation,
  clearDone,
  clearFormationSupport,
  createEmptyFormationState,
  deriveDeadPoolForSide,
  findFormationState,
  formationStepTotals,
  loadFormationState,
  moveArtilleryPointBetweenFormations,
  parseFormationStateDocument,
  removeFormationFromState,
  serializeFormationState,
  setFormationDone,
  setFormationFatigue,
  setFormationMsrBlockedLevel,
  setFormationPreparedDefense,
  setFormationSupportUnitIds,
  setFormationUnitStatus,
  setFormationUnitSteps,
  setIndependentUnitStatus,
  setIndependentUnitSteps,
  setSideUnassignedArtilleryPoints,
  supportCandidateUnitIds,
  supportUnitIdsInUse,
  toggleFormationSupportUnit,
  unassignArtilleryPointFromFormation,
  unassignIndependentUnit,
} from '@/lib/formationState'
import type { FormationStateDocument } from '@/types/formation'
import { makeFormationRoster } from './helpers/formationFixtures'

describe('formation state', () => {
  it('creates an empty version 1 state with sides, empty formations, and roster independents held waiting', () => {
    const roster = makeFormationRoster()

    const state = createEmptyFormationState(roster)

    expect(state).toEqual({
      version: 1,
      sides: [
        {
          id: 'allies',
          unassignedArtilleryPoints: 0,
          formations: [],
          independents: [
            {
              unitId: '602-td-bn',
              status: 'waiting',
              steps: 3,
              assignedFormationId: null,
            },
          ],
        },
        {
          id: 'germans',
          unassignedArtilleryPoints: 0,
          formations: [],
          independents: [
            {
              unitId: '959-sec-static-bn',
              status: 'waiting',
              steps: 3,
              assignedFormationId: null,
            },
          ],
        },
      ],
    })
  })

  it('adds an in-play formation seeded with its intrinsic roster units at roster steps', () => {
    const roster = makeFormationRoster()
    const empty = createEmptyFormationState(roster)

    const next = addFormationToState(empty, roster, 'cca-4-arm-bde')

    expect(empty.sides[0]?.formations).toEqual([])
    expect(next.sides[0]?.formations).toEqual([
      {
        formationId: 'cca-4-arm-bde',
        fatigue: 0,
        preparedDefense: false,
        msrBlockedLevel: 0,
        done: false,
        artilleryPoints: 0,
        supportUnitIds: [],
        units: [
          { unitId: '10-arm-inf-bn', status: 'in_play', steps: 4 },
          { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
        ],
      },
    ])
    expect(next.sides[1]?.formations).toEqual([])
    expect(formationStepTotals(findFormationState(next, 'cca-4-arm-bde')!.formation, roster.sides[0]!.formations[0]!))
      .toEqual({ steps: 7, startingSteps: 7 })
  })

  it('ignores adding an unknown or already present formation', () => {
    const roster = makeFormationRoster()
    const withFormation = addFormationToState(
      createEmptyFormationState(roster),
      roster,
      '11-pz-div',
    )

    expect(addFormationToState(withFormation, roster, 'missing')).toBe(withFormation)
    expect(addFormationToState(withFormation, roster, '11-pz-div')).toBe(withFormation)
  })

  it('removes an in-play formation and cleans removed-formation references', () => {
    const roster = makeFormationRoster()
    let state = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    state = addFormationToState(state, roster, '35-inf-div')
    const allies = state.sides[0]!
    allies.unassignedArtilleryPoints = 1
    allies.formations[0]!.artilleryPoints = 2
    allies.independents[0] = {
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: 'cca-4-arm-bde',
    }

    const next = removeFormationFromState(state, 'cca-4-arm-bde')

    expect(next.sides[0]?.formations.map((formation) => formation.formationId)).toEqual([
      '35-inf-div',
    ])
    expect(next.sides[0]?.unassignedArtilleryPoints).toBe(3)
    expect(next.sides[0]?.independents[0]).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: null,
    })
    expect(findFormationState(next, 'cca-4-arm-bde')).toBeNull()
    expect(findFormationState(next, '35-inf-div')?.side.id).toBe('allies')
  })

  it('leaves state unchanged when removing an absent formation', () => {
    const state = createEmptyFormationState(makeFormationRoster())

    expect(removeFormationFromState(state, 'missing')).toBe(state)
  })
})

describe('formation unit steps', () => {
  function addFormation(): { state: FormationStateDocument; rosterFormation: ReturnType<typeof makeFormationRoster>['sides'][number]['formations'][number] } {
    const roster = makeFormationRoster()
    return {
      state: addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde'),
      rosterFormation: roster.sides[0]!.formations[0]!,
    }
  }

  function unitSteps(state: FormationStateDocument, unitId = '10-arm-inf-bn'): number | undefined {
    return findFormationState(state, 'cca-4-arm-bde')?.formation.units.find(
      (unit) => unit.unitId === unitId,
    )?.steps
  }

  it('sets unit steps immutably and clamps between zero and the roster step value', () => {
    const { state, rosterFormation } = addFormation()

    const reduced = setFormationUnitSteps(state, 'cca-4-arm-bde', '10-arm-inf-bn', 2, rosterFormation)
    expect(unitSteps(reduced)).toBe(2)
    expect(unitSteps(state)).toBe(4)
    expect(reduced.sides[1]).toBe(state.sides[1])
    expect(findFormationState(reduced, 'cca-4-arm-bde')?.formation.units[1]?.steps).toBe(3)

    expect(unitSteps(setFormationUnitSteps(state, 'cca-4-arm-bde', '10-arm-inf-bn', 99, rosterFormation))).toBe(4)
    expect(unitSteps(setFormationUnitSteps(state, 'cca-4-arm-bde', '10-arm-inf-bn', -3, rosterFormation))).toBe(0)
    expect(unitSteps(setFormationUnitSteps(state, 'cca-4-arm-bde', '10-arm-inf-bn', Number.NaN, rosterFormation))).toBe(0)
  })

  it('adjusts unit steps immutably and clamps at both bounds without changing state on a no-op', () => {
    const { state, rosterFormation } = addFormation()

    const reduced = adjustFormationUnitSteps(state, 'cca-4-arm-bde', '10-arm-inf-bn', -1, rosterFormation)
    expect(unitSteps(reduced)).toBe(3)
    expect(unitSteps(state)).toBe(4)

    const maxed = adjustFormationUnitSteps(state, 'cca-4-arm-bde', '10-arm-inf-bn', 1, rosterFormation)
    expect(maxed).toBe(state)

    const atZero = adjustFormationUnitSteps(
      setFormationUnitSteps(state, 'cca-4-arm-bde', '10-arm-inf-bn', 0, rosterFormation),
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      -1,
      rosterFormation,
    )
    expect(unitSteps(atZero)).toBe(0)
    expect(adjustFormationUnitSteps(atZero, 'cca-4-arm-bde', '10-arm-inf-bn', 0, rosterFormation)).toBe(atZero)
  })

  it('ignores unknown formations, units, and roster units and returns the same state for unchanged steps', () => {
    const { state, rosterFormation } = addFormation()

    expect(setFormationUnitSteps(state, 'missing', '10-arm-inf-bn', 1, rosterFormation)).toBe(state)
    expect(setFormationUnitSteps(state, 'cca-4-arm-bde', 'missing', 1, rosterFormation)).toBe(state)
    expect(setFormationUnitSteps(state, 'cca-4-arm-bde', '1-137-inf-bn', 1, rosterFormation)).toBe(state)
    expect(setFormationUnitSteps(state, 'cca-4-arm-bde', '10-arm-inf-bn', 4, rosterFormation)).toBe(state)
    expect(adjustFormationUnitSteps(state, 'missing', '10-arm-inf-bn', -1, rosterFormation)).toBe(state)
    expect(adjustFormationUnitSteps(state, 'cca-4-arm-bde', 'missing', -1, rosterFormation)).toBe(state)
    expect(adjustFormationUnitSteps(state, 'cca-4-arm-bde', '10-arm-inf-bn', Number.NaN, rosterFormation)).toBe(state)
  })

  it('excludes waiting units from formation step totals while preserving their stored steps', () => {
    const { state, rosterFormation } = addFormation()
    const waiting = findFormationState(state, 'cca-4-arm-bde')!.formation
    waiting.units[1] = { ...waiting.units[1]!, status: 'waiting', steps: 1 }

    expect(formationStepTotals(waiting, rosterFormation)).toEqual({ steps: 4, startingSteps: 4 })
    expect(waiting.units[1]?.steps).toBe(1)
  })
})

describe('formation unit waiting status', () => {
  function addFormation(): {
    state: FormationStateDocument
    rosterFormation: ReturnType<typeof makeFormationRoster>['sides'][number]['formations'][number]
  } {
    const roster = makeFormationRoster()
    return {
      state: addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde'),
      rosterFormation: roster.sides[0]!.formations[0]!,
    }
  }

  function unitOf(state: FormationStateDocument, unitId = '10-arm-inf-bn') {
    return findFormationState(state, 'cca-4-arm-bde')?.formation.units.find(
      (unit) => unit.unitId === unitId,
    )
  }

  function supportOf(state: FormationStateDocument, formationId = 'cca-4-arm-bde'): string[] {
    return findFormationState(state, formationId)?.formation.supportUnitIds ?? []
  }

  it('moves an intrinsic unit to waiting and back immutably, preserving steps and clearing Support on waiting', () => {
    const { state, rosterFormation } = addFormation()
    const reduced = setFormationUnitSteps(state, 'cca-4-arm-bde', '10-arm-inf-bn', 2, rosterFormation)
    const supported = toggleFormationSupportUnit(reduced, 'cca-4-arm-bde', '10-arm-inf-bn')

    const waiting = setFormationUnitStatus(supported, 'cca-4-arm-bde', '10-arm-inf-bn', 'waiting')

    expect(unitOf(waiting)).toEqual({ unitId: '10-arm-inf-bn', status: 'waiting', steps: 2 })
    expect(unitOf(supported)?.status).toBe('in_play')
    expect(supportOf(waiting)).toEqual([])
    expect(supportOf(supported)).toEqual(['10-arm-inf-bn'])
    expect(waiting.sides[1]).toBe(supported.sides[1])
    expect(unitOf(waiting, '37-arm-bn')).toEqual({
      unitId: '37-arm-bn',
      status: 'in_play',
      steps: 3,
    })

    const waitingFound = findFormationState(waiting, 'cca-4-arm-bde')!
    expect(formationStepTotals(waitingFound.formation, rosterFormation)).toEqual({
      steps: 3,
      startingSteps: 3,
    })
    expect(supportCandidateUnitIds(waitingFound.side, waitingFound.formation)).toEqual([
      '37-arm-bn',
    ])

    const inPlay = setFormationUnitStatus(waiting, 'cca-4-arm-bde', '10-arm-inf-bn', 'in_play')
    expect(unitOf(inPlay)).toEqual({ unitId: '10-arm-inf-bn', status: 'in_play', steps: 2 })
    expect(supportOf(inPlay)).toEqual([])
    const inPlayFound = findFormationState(inPlay, 'cca-4-arm-bde')!
    expect(formationStepTotals(inPlayFound.formation, rosterFormation)).toEqual({
      steps: 5,
      startingSteps: 7,
    })
    expect(supportCandidateUnitIds(inPlayFound.side, inPlayFound.formation)).toEqual([
      '10-arm-inf-bn',
      '37-arm-bn',
    ])
  })

  it('ignores unknown formations, units, and same-status updates', () => {
    const { state } = addFormation()

    expect(setFormationUnitStatus(state, 'missing', '10-arm-inf-bn', 'waiting')).toBe(state)
    expect(setFormationUnitStatus(state, 'cca-4-arm-bde', 'missing', 'waiting')).toBe(state)
    expect(setFormationUnitStatus(state, 'cca-4-arm-bde', '10-arm-inf-bn', 'in_play')).toBe(state)

    const waiting = setFormationUnitStatus(state, 'cca-4-arm-bde', '10-arm-inf-bn', 'waiting')
    expect(setFormationUnitStatus(waiting, 'cca-4-arm-bde', '10-arm-inf-bn', 'waiting')).toBe(
      waiting,
    )
  })

  it('clears any same-side Support reference to a unit moved to waiting', () => {
    const roster = makeFormationRoster()
    let state = addFormationToState(
      createEmptyFormationState(roster),
      roster,
      'cca-4-arm-bde',
    )
    state = addFormationToState(state, roster, '35-inf-div')
    const allies = state.sides[0]!
    const withCrossSupport: FormationStateDocument = {
      version: 1,
      sides: [
        {
          ...allies,
          formations: allies.formations.map((formation) =>
            formation.formationId === '35-inf-div'
              ? { ...formation, supportUnitIds: ['10-arm-inf-bn', '1-137-inf-bn'] }
              : formation,
          ),
        },
        state.sides[1]!,
      ],
    }

    const waiting = setFormationUnitStatus(
      withCrossSupport,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      'waiting',
    )

    expect(supportOf(waiting, '35-inf-div')).toEqual(['1-137-inf-bn'])
    expect(unitOf(waiting)?.status).toBe('waiting')
  })
})

describe('independent unit transitions', () => {
  function addAllFormations(): FormationStateDocument {
    const roster = makeFormationRoster()
    let state = createEmptyFormationState(roster)
    state = addFormationToState(state, roster, 'cca-4-arm-bde')
    state = addFormationToState(state, roster, '35-inf-div')
    state = addFormationToState(state, roster, '11-pz-div')
    return state
  }

  function independentOf(state: FormationStateDocument, sideId = 'allies') {
    return state.sides
      .find((side) => side.id === sideId)
      ?.independents.find((independent) => independent.unitId === '602-td-bn')
  }

  function supportOf(state: FormationStateDocument, formationId: string): string[] {
    return findFormationState(state, formationId)?.formation.supportUnitIds ?? []
  }

  it('moves an independent unit into play and back to waiting, preserving steps and clearing assignment and Support on waiting', () => {
    const roster = makeFormationRoster()
    const rosterIndependent = roster.sides[0]!.independents[0]!
    let state = addAllFormations()
    state = setIndependentUnitSteps(state, 'allies', '602-td-bn', 2, rosterIndependent)
    const inPlay = setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play')
    expect(independentOf(inPlay)).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: null,
    })
    expect(independentOf(inPlay, 'germans')).toEqual(independentOf(state, 'germans'))
    expect(inPlay.sides[1]).toBe(state.sides[1])

    const assigned = assignIndependentUnitToFormation(inPlay, 'allies', '602-td-bn', 'cca-4-arm-bde')
    const supported = toggleFormationSupportUnit(assigned, 'cca-4-arm-bde', '602-td-bn')
    expect(supportOf(supported, 'cca-4-arm-bde')).toEqual(['602-td-bn'])

    const waiting = setIndependentUnitStatus(supported, 'allies', '602-td-bn', 'waiting')
    expect(independentOf(waiting)).toEqual({
      unitId: '602-td-bn',
      status: 'waiting',
      steps: 2,
      assignedFormationId: null,
    })
    expect(supportOf(waiting, 'cca-4-arm-bde')).toEqual([])
    expect(independentsCandidateIds(waiting, 'cca-4-arm-bde')).toEqual(['10-arm-inf-bn', '37-arm-bn'])

    const unchanged = setIndependentUnitStatus(waiting, 'allies', '602-td-bn', 'waiting')
    expect(unchanged).toBe(waiting)
    expect(setIndependentUnitStatus(state, 'allies', '602-td-bn', 'waiting')).toBe(state)
    expect(setIndependentUnitStatus(state, 'missing', '602-td-bn', 'in_play')).toBe(state)
    expect(setIndependentUnitStatus(state, 'allies', 'missing', 'in_play')).toBe(state)
  })

  it('normalizes an inconsistent waiting independent unit back to unassigned and clears its Support when sent to waiting', () => {
    const state = addAllFormations()
    const malformed: FormationStateDocument = {
      version: 1,
      sides: [
        {
          ...state.sides[0]!,
          formations: state.sides[0]!.formations.map((formation) =>
            formation.formationId === 'cca-4-arm-bde'
              ? { ...formation, supportUnitIds: ['602-td-bn'] }
              : formation,
          ),
          independents: state.sides[0]!.independents.map((independent) => ({
            ...independent,
            status: 'waiting',
            assignedFormationId: 'cca-4-arm-bde',
          })),
        },
        state.sides[1]!,
      ],
    }

    const normalized = setIndependentUnitStatus(malformed, 'allies', '602-td-bn', 'waiting')

    expect(independentOf(normalized)).toMatchObject({
      status: 'waiting',
      assignedFormationId: null,
    })
    expect(supportOf(normalized, 'cca-4-arm-bde')).toEqual([])
  })

  it('sets and adjusts independent unit steps clamped to the roster bounds', () => {
    const roster = makeFormationRoster()
    const rosterIndependent = roster.sides[0]!.independents[0]!
    const state = addAllFormations()

    const reduced = setIndependentUnitSteps(state, 'allies', '602-td-bn', 1, rosterIndependent)
    expect(independentOf(reduced)?.steps).toBe(1)
    expect(independentOf(state)?.steps).toBe(3)

    expect(independentOf(setIndependentUnitSteps(state, 'allies', '602-td-bn', 99, rosterIndependent))?.steps).toBe(3)
    expect(independentOf(setIndependentUnitSteps(state, 'allies', '602-td-bn', -2, rosterIndependent))?.steps).toBe(0)
    expect(independentOf(setIndependentUnitSteps(state, 'allies', '602-td-bn', Number.NaN, rosterIndependent))?.steps).toBe(0)

    const adjusted = adjustIndependentUnitSteps(state, 'allies', '602-td-bn', -1, rosterIndependent)
    expect(independentOf(adjusted)?.steps).toBe(2)
    expect(independentOf(state)?.steps).toBe(3)
    expect(adjusted.sides[1]).toBe(state.sides[1])
    expect(adjustIndependentUnitSteps(state, 'allies', '602-td-bn', 1, rosterIndependent)).toBe(state)
    const atZero = setIndependentUnitSteps(state, 'allies', '602-td-bn', 0, rosterIndependent)
    expect(adjustIndependentUnitSteps(atZero, 'allies', '602-td-bn', -1, rosterIndependent)).toBe(atZero)

    expect(setIndependentUnitSteps(state, 'missing', '602-td-bn', 1, rosterIndependent)).toBe(state)
    expect(setIndependentUnitSteps(state, 'allies', 'missing', 1, rosterIndependent)).toBe(state)
    expect(setIndependentUnitSteps(state, 'allies', '602-td-bn', 1, { ...rosterIndependent, id: 'other' })).toBe(state)
    expect(adjustIndependentUnitSteps(state, 'allies', '602-td-bn', Number.NaN, rosterIndependent)).toBe(state)
    expect(adjustIndependentUnitSteps(state, 'allies', '602-td-bn', -1, { ...rosterIndependent, id: 'other' })).toBe(state)
    expect(adjustIndependentUnitSteps(state, 'missing', '602-td-bn', -1, rosterIndependent)).toBe(state)
    expect(adjustIndependentUnitSteps(state, 'allies', 'missing', -1, rosterIndependent)).toBe(state)
  })

  it('assigns an in-play independent to a same-side in-play formation exclusively and preserves steps', () => {
    const roster = makeFormationRoster()
    const rosterIndependent = roster.sides[0]!.independents[0]!
    let state = addAllFormations()
    state = setIndependentUnitSteps(state, 'allies', '602-td-bn', 2, rosterIndependent)
    state = setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play')

    const assigned = assignIndependentUnitToFormation(state, 'allies', '602-td-bn', 'cca-4-arm-bde')
    expect(independentOf(assigned)).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: 'cca-4-arm-bde',
    })
    expect(independentOf(state)?.assignedFormationId).toBeNull()
    expect(assigned.sides[1]).toBe(state.sides[1])

    const moved = assignIndependentUnitToFormation(assigned, 'allies', '602-td-bn', '35-inf-div')
    expect(independentOf(moved)).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: '35-inf-div',
    })
    expect(independentOf(assigned)?.assignedFormationId).toBe('cca-4-arm-bde')

    expect(assignIndependentUnitToFormation(assigned, 'allies', '602-td-bn', 'cca-4-arm-bde')).toBe(assigned)
    const waiting = addAllFormations()
    expect(assignIndependentUnitToFormation(waiting, 'allies', '602-td-bn', 'cca-4-arm-bde')).toBe(waiting)
    expect(assignIndependentUnitToFormation(assigned, 'allies', '602-td-bn', 'missing')).toBe(assigned)
    expect(assignIndependentUnitToFormation(assigned, 'allies', '602-td-bn', '11-pz-div')).toBe(assigned)
    expect(assignIndependentUnitToFormation(assigned, 'germans', '602-td-bn', '11-pz-div')).toBe(assigned)
    expect(assignIndependentUnitToFormation(assigned, 'allies', 'missing', 'cca-4-arm-bde')).toBe(assigned)
  })

  it('clears Support from the old formation when moving or unassigning an independent unit', () => {
    let state = addAllFormations()
    state = setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play')
    state = assignIndependentUnitToFormation(state, 'allies', '602-td-bn', 'cca-4-arm-bde')
    state = toggleFormationSupportUnit(state, 'cca-4-arm-bde', '602-td-bn')
    expect(supportOf(state, 'cca-4-arm-bde')).toEqual(['602-td-bn'])

    const moved = assignIndependentUnitToFormation(state, 'allies', '602-td-bn', '35-inf-div')
    expect(supportOf(moved, 'cca-4-arm-bde')).toEqual([])
    expect(supportOf(moved, '35-inf-div')).toEqual([])
    expect(independentOf(moved)?.assignedFormationId).toBe('35-inf-div')

    const reassignedWithSupport = toggleFormationSupportUnit(moved, '35-inf-div', '602-td-bn')
    expect(supportOf(reassignedWithSupport, '35-inf-div')).toEqual(['602-td-bn'])
    const unassigned = unassignIndependentUnit(reassignedWithSupport, 'allies', '602-td-bn')
    expect(independentOf(unassigned)).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 3,
      assignedFormationId: null,
    })
    expect(supportOf(unassigned, '35-inf-div')).toEqual([])
    const unassignedBase = setIndependentUnitStatus(addAllFormations(), 'allies', '602-td-bn', 'in_play')
    expect(unassignIndependentUnit(unassignedBase, 'allies', '602-td-bn')).toBe(unassignedBase)
    expect(unassignIndependentUnit(state, 'missing', '602-td-bn')).toBe(state)
    expect(unassignIndependentUnit(state, 'allies', 'missing')).toBe(state)
  })

  it('offers only in-play assigned independent units as Support candidates and allows them as Support', () => {
    const state = addAllFormations()
    const unassignedInPlay = setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play')
    expect(independentsCandidateIds(unassignedInPlay, 'cca-4-arm-bde')).toEqual([
      '10-arm-inf-bn',
      '37-arm-bn',
    ])

    const assigned = assignIndependentUnitToFormation(
      unassignedInPlay,
      'allies',
      '602-td-bn',
      'cca-4-arm-bde',
    )
    expect(independentsCandidateIds(assigned, 'cca-4-arm-bde')).toEqual([
      '10-arm-inf-bn',
      '37-arm-bn',
      '602-td-bn',
    ])
    expect(independentsCandidateIds(assigned, '35-inf-div')).toEqual(['1-137-inf-bn'])

    const supported = toggleFormationSupportUnit(assigned, 'cca-4-arm-bde', '602-td-bn')
    expect(supportOf(supported, 'cca-4-arm-bde')).toEqual(['602-td-bn'])
    expect(toggleFormationSupportUnit(assigned, '35-inf-div', '602-td-bn')).toBe(assigned)
    expect(
      supportOf(
        setFormationSupportUnitIds(assigned, '35-inf-div', ['602-td-bn', '1-137-inf-bn']),
        '35-inf-div',
      ),
    ).toEqual(['1-137-inf-bn'])

    const waiting = setIndependentUnitStatus(
      assignIndependentUnitToFormation(
        setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play'),
        'allies',
        '602-td-bn',
        'cca-4-arm-bde',
      ),
      'allies',
      '602-td-bn',
      'waiting',
    )
    expect(independentsCandidateIds(waiting, 'cca-4-arm-bde')).toEqual(['10-arm-inf-bn', '37-arm-bn'])
    expect(toggleFormationSupportUnit(waiting, 'cca-4-arm-bde', '602-td-bn')).toBe(waiting)
  })

  it('unassigns assigned independent units and clears their Support when removing a formation while preserving steps', () => {
    let state = addAllFormations()
    state = setIndependentUnitSteps(
      state,
      'allies',
      '602-td-bn',
      1,
      makeFormationRoster().sides[0]!.independents[0]!,
    )
    state = setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play')
    state = assignIndependentUnitToFormation(state, 'allies', '602-td-bn', 'cca-4-arm-bde')
    state = toggleFormationSupportUnit(state, 'cca-4-arm-bde', '602-td-bn')

    const removed = removeFormationFromState(state, 'cca-4-arm-bde')

    expect(independentOf(removed)).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 1,
      assignedFormationId: null,
    })
    expect(supportOf(removed, '35-inf-div')).toEqual([])
    expect(independentsCandidateIds(removed, '35-inf-div')).toEqual(['1-137-inf-bn'])
  })
})

function independentsCandidateIds(state: FormationStateDocument, formationId: string): string[] {
  const found = findFormationState(state, formationId)
  if (!found) return []
  return supportCandidateUnitIds(found.side, found.formation)
}

describe('formation Support transitions', () => {
  function addAllFormations(): FormationStateDocument {
    const roster = makeFormationRoster()
    let state = createEmptyFormationState(roster)
    state = addFormationToState(state, roster, 'cca-4-arm-bde')
    state = addFormationToState(state, roster, '35-inf-div')
    state = addFormationToState(state, roster, '11-pz-div')
    return state
  }

  function supportOf(state: FormationStateDocument, formationId: string): string[] {
    return findFormationState(state, formationId)?.formation.supportUnitIds ?? []
  }

  it('offers only in-play intrinsic units as Support candidates', () => {
    const state = addAllFormations()
    const cca = findFormationState(state, 'cca-4-arm-bde')!.formation
    const allies = state.sides[0]!
    expect(supportCandidateUnitIds(allies, cca)).toEqual(['10-arm-inf-bn', '37-arm-bn'])

    const withWaiting = {
      ...cca,
      units: [
        { ...cca.units[0]!, status: 'waiting' as const },
        cca.units[1]!,
      ],
    }
    expect(supportCandidateUnitIds(allies, withWaiting)).toEqual(['37-arm-bn'])
  })

  it('toggles and clears Support immutably while filtering unowned, waiting, duplicate, and unknown ids', () => {
    const state = addAllFormations()

    const withOne = toggleFormationSupportUnit(state, 'cca-4-arm-bde', '10-arm-inf-bn')
    expect(supportOf(withOne, 'cca-4-arm-bde')).toEqual(['10-arm-inf-bn'])
    expect(supportOf(state, 'cca-4-arm-bde')).toEqual([])
    expect(withOne.sides[1]).toBe(state.sides[1])

    const withBoth = toggleFormationSupportUnit(withOne, 'cca-4-arm-bde', '37-arm-bn')
    expect(supportOf(withBoth, 'cca-4-arm-bde')).toEqual(['10-arm-inf-bn', '37-arm-bn'])

    const removed = toggleFormationSupportUnit(withBoth, 'cca-4-arm-bde', '10-arm-inf-bn')
    expect(supportOf(removed, 'cca-4-arm-bde')).toEqual(['37-arm-bn'])

    expect(toggleFormationSupportUnit(state, 'cca-4-arm-bde', '1-137-inf-bn')).toBe(state)
    expect(toggleFormationSupportUnit(state, 'cca-4-arm-bde', 'ghost')).toBe(state)
    expect(toggleFormationSupportUnit(state, 'missing', '10-arm-inf-bn')).toBe(state)

    const set = setFormationSupportUnitIds(state, 'cca-4-arm-bde', [
      '10-arm-inf-bn',
      '10-arm-inf-bn',
      '1-137-inf-bn',
      'i-15-pz-bn',
      'ghost',
      '37-arm-bn',
    ])
    expect(supportOf(set, 'cca-4-arm-bde')).toEqual(['10-arm-inf-bn', '37-arm-bn'])
    expect(setFormationSupportUnitIds(state, 'cca-4-arm-bde', [])).toBe(state)
    expect(clearFormationSupport(state, 'cca-4-arm-bde')).toBe(state)
    expect(supportOf(clearFormationSupport(withOne, 'cca-4-arm-bde'), 'cca-4-arm-bde')).toEqual([])
  })

  it('cleans up Support when a unit becomes ineligible', () => {
    const state = addAllFormations()
    const withSupport = toggleFormationSupportUnit(state, 'cca-4-arm-bde', '10-arm-inf-bn')
    const cca = findFormationState(withSupport, 'cca-4-arm-bde')!.formation
    const waitingSide = {
      ...withSupport.sides[0]!,
      formations: withSupport.sides[0]!.formations.map((formation) =>
        formation.formationId === 'cca-4-arm-bde'
          ? {
              ...formation,
              units: formation.units.map((unit) =>
                unit.unitId === '10-arm-inf-bn' ? { ...unit, status: 'waiting' as const } : unit,
              ),
            }
          : formation,
      ),
    }
    const waitingState: FormationStateDocument = {
      version: 1,
      sides: [waitingSide, withSupport.sides[1]!],
    }
    const waitingFormation = findFormationState(waitingState, 'cca-4-arm-bde')!.formation
    expect(supportCandidateUnitIds(waitingSide, waitingFormation)).toEqual(['37-arm-bn'])
    expect(supportCandidateUnitIds(waitingSide, cca)).toEqual(['10-arm-inf-bn', '37-arm-bn'])
    expect(supportOf(setFormationSupportUnitIds(waitingState, 'cca-4-arm-bde', ['10-arm-inf-bn']), 'cca-4-arm-bde')).toEqual([])
    expect(setFormationSupportUnitIds(waitingState, 'cca-4-arm-bde', ['10-arm-inf-bn']).sides[0]?.formations[0]?.supportUnitIds).toEqual([])
  })

  it('enforces single-Support ownership across formations on the same side', () => {
    const base = addAllFormations()
    const sharedUnit = { unitId: '10-arm-inf-bn', status: 'in_play' as const, steps: 4 }
    const sharedState: FormationStateDocument = {
      version: 1,
      sides: [
        {
          ...base.sides[0]!,
          formations: base.sides[0]!.formations.map((formation) =>
            formation.formationId === '35-inf-div'
              ? { ...formation, units: [...formation.units, sharedUnit] }
              : formation,
          ),
        },
        base.sides[1]!,
      ],
    }
    const cca = findFormationState(sharedState, 'cca-4-arm-bde')!.formation
    const other = findFormationState(sharedState, '35-inf-div')!.formation
    expect(supportCandidateUnitIds(sharedState.sides[0]!, other)).toEqual(['1-137-inf-bn', '10-arm-inf-bn'])

    const supported = toggleFormationSupportUnit(sharedState, 'cca-4-arm-bde', '10-arm-inf-bn')
    expect(supportOf(supported, 'cca-4-arm-bde')).toEqual(['10-arm-inf-bn'])
    expect(supportUnitIdsInUse(supported, 'allies', '35-inf-div')).toEqual(['10-arm-inf-bn'])
    expect(supportUnitIdsInUse(supported, 'allies', 'cca-4-arm-bde')).toEqual([])
    expect(supportUnitIdsInUse(supported, 'allies')).toEqual(['10-arm-inf-bn'])
    expect(supportUnitIdsInUse(supported, 'germans')).toEqual([])

    expect(toggleFormationSupportUnit(supported, '35-inf-div', '10-arm-inf-bn')).toBe(supported)
    expect(
      supportOf(
        setFormationSupportUnitIds(supported, '35-inf-div', ['10-arm-inf-bn', '1-137-inf-bn']),
        '35-inf-div',
      ),
    ).toEqual(['1-137-inf-bn'])
    expect(supportOf(setFormationSupportUnitIds(supported, '35-inf-div', ['10-arm-inf-bn']), '35-inf-div')).toEqual([])
    expect(supportCandidateUnitIds(sharedState.sides[0]!, cca)).toEqual(['10-arm-inf-bn', '37-arm-bn'])
  })

  it('scopes Support ownership to the same side', () => {
    const base = addAllFormations()
    const sharedUnit = { unitId: '10-arm-inf-bn', status: 'in_play' as const, steps: 4 }
    const sharedState: FormationStateDocument = {
      version: 1,
      sides: [
        base.sides[0]!,
        {
          ...base.sides[1]!,
          formations: base.sides[1]!.formations.map((formation) => ({
            ...formation,
            units: [...formation.units, sharedUnit],
          })),
        },
      ],
    }

    const alliesSupport = toggleFormationSupportUnit(sharedState, 'cca-4-arm-bde', '10-arm-inf-bn')
    const bothSides = toggleFormationSupportUnit(alliesSupport, '11-pz-div', '10-arm-inf-bn')
    expect(supportOf(bothSides, 'cca-4-arm-bde')).toEqual(['10-arm-inf-bn'])
    expect(supportOf(bothSides, '11-pz-div')).toEqual(['10-arm-inf-bn'])
    expect(supportUnitIdsInUse(bothSides, 'germans', '11-pz-div')).toEqual([])
  })

  it('clears removed formation Support references, including assigned independents, when removing a formation', () => {
    const base = addAllFormations()
    const allies = base.sides[0]!
    const modified: FormationStateDocument = {
      version: 1,
      sides: [
        {
          ...allies,
          formations: allies.formations.map((formation) =>
            formation.formationId === '35-inf-div'
              ? { ...formation, supportUnitIds: ['10-arm-inf-bn', '602-td-bn', '1-137-inf-bn'] }
              : formation,
          ),
          independents: allies.independents.map((independent) => ({
            ...independent,
            status: 'in_play',
            assignedFormationId: 'cca-4-arm-bde',
          })),
        },
        base.sides[1]!,
      ],
    }

    const next = removeFormationFromState(modified, 'cca-4-arm-bde')
    expect(supportOf(next, '35-inf-div')).toEqual(['1-137-inf-bn'])
    expect(next.sides[0]?.independents[0]?.assignedFormationId).toBeNull()
  })
})

describe('formation marker transitions', () => {
  function addFormation(): FormationStateDocument {
    const roster = makeFormationRoster()
    return addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
  }

  function formationOf(state: FormationStateDocument) {
    return findFormationState(state, 'cca-4-arm-bde')!.formation
  }

  it('sets each formation marker immutably', () => {
    const state = addFormation()

    const withFatigue = setFormationFatigue(state, 'cca-4-arm-bde', 'fresh')
    expect(formationOf(withFatigue).fatigue).toBe('fresh')
    expect(formationOf(state).fatigue).toBe(0)

    const withPreparedDefense = setFormationPreparedDefense(withFatigue, 'cca-4-arm-bde', true)
    expect(formationOf(withPreparedDefense).preparedDefense).toBe(true)
    expect(formationOf(withFatigue).preparedDefense).toBe(false)

    const withMsr = setFormationMsrBlockedLevel(withPreparedDefense, 'cca-4-arm-bde', 2)
    expect(formationOf(withMsr).msrBlockedLevel).toBe(2)
    expect(formationOf(withPreparedDefense).msrBlockedLevel).toBe(0)

    const withDone = setFormationDone(withMsr, 'cca-4-arm-bde', true)
    expect(formationOf(withDone).done).toBe(true)
    expect(formationOf(withMsr).done).toBe(false)

    expect(withDone).not.toBe(withMsr)
    expect(withFatigue.sides[1]).toBe(state.sides[1])
  })

  it('returns the same state for unknown formations and unchanged marker values', () => {
    const state = addFormation()

    expect(setFormationFatigue(state, 'missing', 'fresh')).toBe(state)
    expect(setFormationPreparedDefense(state, 'missing', true)).toBe(state)
    expect(setFormationMsrBlockedLevel(state, 'missing', 1)).toBe(state)
    expect(setFormationDone(state, 'missing', true)).toBe(state)
    expect(setFormationFatigue(state, 'cca-4-arm-bde', 0)).toBe(state)
    expect(setFormationPreparedDefense(state, 'cca-4-arm-bde', false)).toBe(state)
    expect(setFormationMsrBlockedLevel(state, 'cca-4-arm-bde', 0)).toBe(state)
    expect(setFormationDone(state, 'cca-4-arm-bde', false)).toBe(state)
  })

  it('clears Done for every formation across sides while preserving other markers', () => {
    const roster = makeFormationRoster()
    let state = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    state = addFormationToState(state, roster, '11-pz-div')
    state = setFormationDone(state, 'cca-4-arm-bde', true)
    state = setFormationDone(state, '11-pz-div', true)
    state = setFormationFatigue(state, '11-pz-div', 3)
    state = setFormationPreparedDefense(state, '11-pz-div', true)

    const cleared = clearDone(state)

    expect(findFormationState(cleared, 'cca-4-arm-bde')?.formation.done).toBe(false)
    expect(findFormationState(cleared, '11-pz-div')?.formation).toMatchObject({
      done: false,
      fatigue: 3,
      preparedDefense: true,
    })
    expect(findFormationState(state, 'cca-4-arm-bde')?.formation.done).toBe(true)
    expect(findFormationState(state, '11-pz-div')?.formation.done).toBe(true)
  })

  it('leaves state unchanged when no formation is Done', () => {
    const state = addFormation()

    expect(clearDone(state)).toBe(state)
  })
})

describe('artillery pool and reassignment transitions', () => {
  function stateWithAlliesFormations(): FormationStateDocument {
    const roster = makeFormationRoster()
    let state = createEmptyFormationState(roster)
    state = addFormationToState(state, roster, 'cca-4-arm-bde')
    state = addFormationToState(state, roster, '35-inf-div')
    state = addFormationToState(state, roster, '11-pz-div')
    return state
  }

  function poolOf(state: FormationStateDocument, sideId = 'allies'): number | undefined {
    return state.sides.find((side) => side.id === sideId)?.unassignedArtilleryPoints
  }

  function artilleryOf(state: FormationStateDocument, formationId: string): number | undefined {
    return findFormationState(state, formationId)?.formation.artilleryPoints
  }

  function sideTotal(state: FormationStateDocument, sideId = 'allies'): number {
    const side = state.sides.find((entry) => entry.id === sideId)
    if (!side) return 0
    return (
      side.unassignedArtilleryPoints +
      side.formations.reduce((sum, formation) => sum + formation.artilleryPoints, 0)
    )
  }

  it('sets and adjusts a side pool non-negatively and integrally without mutating state', () => {
    const state = stateWithAlliesFormations()

    const withPool = setSideUnassignedArtilleryPoints(state, 'allies', 3)
    expect(poolOf(withPool)).toBe(3)
    expect(poolOf(state)).toBe(0)
    expect(withPool.sides[1]).toBe(state.sides[1])

    expect(poolOf(setSideUnassignedArtilleryPoints(state, 'allies', -2))).toBe(0)
    expect(poolOf(setSideUnassignedArtilleryPoints(state, 'allies', 2.9))).toBe(2)
    expect(poolOf(setSideUnassignedArtilleryPoints(state, 'allies', Number.NaN))).toBe(0)
    expect(setSideUnassignedArtilleryPoints(state, 'allies', 0)).toBe(state)
    expect(setSideUnassignedArtilleryPoints(state, 'missing', 2)).toBe(state)

    const increased = adjustSideUnassignedArtilleryPoints(state, 'allies', 2)
    expect(poolOf(increased)).toBe(2)
    expect(poolOf(adjustSideUnassignedArtilleryPoints(increased, 'allies', -1))).toBe(1)
    expect(poolOf(state)).toBe(0)
    expect(adjustSideUnassignedArtilleryPoints(state, 'allies', -1)).toBe(state)
    expect(adjustSideUnassignedArtilleryPoints(state, 'allies', 0)).toBe(state)
    expect(adjustSideUnassignedArtilleryPoints(state, 'allies', Number.NaN)).toBe(state)
    expect(adjustSideUnassignedArtilleryPoints(state, 'missing', 1)).toBe(state)
  })

  it('assigns one point from the side pool only when the pool is positive and the formation is below the cap', () => {
    const state = setSideUnassignedArtilleryPoints(stateWithAlliesFormations(), 'allies', 7)

    const assigned = assignArtilleryPointToFormation(state, 'cca-4-arm-bde')
    expect(artilleryOf(assigned, 'cca-4-arm-bde')).toBe(1)
    expect(poolOf(assigned)).toBe(6)
    expect(sideTotal(assigned)).toBe(7)
    expect(artilleryOf(state, 'cca-4-arm-bde')).toBe(0)
    expect(poolOf(state)).toBe(7)
    expect(assigned.sides[1]).toBe(state.sides[1])

    let capped = assigned
    for (let index = 0; index < 4; index++) {
      capped = assignArtilleryPointToFormation(capped, 'cca-4-arm-bde')
    }
    expect(artilleryOf(capped, 'cca-4-arm-bde')).toBe(5)
    expect(poolOf(capped)).toBe(2)
    expect(assignArtilleryPointToFormation(capped, 'cca-4-arm-bde')).toBe(capped)

    const emptyPool = stateWithAlliesFormations()
    expect(assignArtilleryPointToFormation(emptyPool, 'cca-4-arm-bde')).toBe(emptyPool)
    expect(assignArtilleryPointToFormation(state, 'missing')).toBe(state)
  })

  it('unassigns one point from a formation back to the side pool only when the formation has points', () => {
    let state = setSideUnassignedArtilleryPoints(stateWithAlliesFormations(), 'allies', 3)
    state = assignArtilleryPointToFormation(state, 'cca-4-arm-bde')
    state = assignArtilleryPointToFormation(state, 'cca-4-arm-bde')
    expect(artilleryOf(state, 'cca-4-arm-bde')).toBe(2)
    expect(poolOf(state)).toBe(1)

    const unassigned = unassignArtilleryPointFromFormation(state, 'cca-4-arm-bde')
    expect(artilleryOf(unassigned, 'cca-4-arm-bde')).toBe(1)
    expect(poolOf(unassigned)).toBe(2)
    expect(sideTotal(unassigned)).toBe(sideTotal(state))
    expect(artilleryOf(state, 'cca-4-arm-bde')).toBe(2)
    expect(poolOf(state)).toBe(1)
    expect(unassigned.sides[1]).toBe(state.sides[1])

    const atZero = stateWithAlliesFormations()
    expect(unassignArtilleryPointFromFormation(atZero, 'cca-4-arm-bde')).toBe(atZero)
    expect(unassignArtilleryPointFromFormation(state, 'missing')).toBe(state)
  })

  it('moves one point directly between same-side formations, preserving the side total', () => {
    let state = setSideUnassignedArtilleryPoints(stateWithAlliesFormations(), 'allies', 3)
    state = assignArtilleryPointToFormation(state, 'cca-4-arm-bde')
    state = assignArtilleryPointToFormation(state, 'cca-4-arm-bde')
    state = assignArtilleryPointToFormation(state, '35-inf-div')
    const total = sideTotal(state)
    expect(total).toBe(3)

    const moved = moveArtilleryPointBetweenFormations(state, 'cca-4-arm-bde', '35-inf-div')
    expect(artilleryOf(moved, 'cca-4-arm-bde')).toBe(1)
    expect(artilleryOf(moved, '35-inf-div')).toBe(2)
    expect(poolOf(moved)).toBe(0)
    expect(sideTotal(moved)).toBe(total)
    expect(artilleryOf(state, 'cca-4-arm-bde')).toBe(2)
    expect(artilleryOf(state, '35-inf-div')).toBe(1)
    expect(moved.sides[1]).toBe(state.sides[1])

    expect(moveArtilleryPointBetweenFormations(state, '35-inf-div', '35-inf-div')).toBe(state)
    expect(moveArtilleryPointBetweenFormations(state, 'missing', '35-inf-div')).toBe(state)
    expect(moveArtilleryPointBetweenFormations(state, 'cca-4-arm-bde', 'missing')).toBe(state)
    expect(moveArtilleryPointBetweenFormations(state, 'cca-4-arm-bde', '11-pz-div')).toBe(state)

    const sourceEmpty = unassignArtilleryPointFromFormation(
      unassignArtilleryPointFromFormation(state, '35-inf-div'),
      'cca-4-arm-bde',
    )
    expect(moveArtilleryPointBetweenFormations(sourceEmpty, '35-inf-div', 'cca-4-arm-bde')).toBe(
      sourceEmpty,
    )

    let fullDestination = setSideUnassignedArtilleryPoints(state, 'allies', 4)
    for (let index = 0; index < 4; index++) {
      fullDestination = assignArtilleryPointToFormation(fullDestination, '35-inf-div')
    }
    expect(artilleryOf(fullDestination, '35-inf-div')).toBe(5)
    expect(moveArtilleryPointBetweenFormations(fullDestination, 'cca-4-arm-bde', '35-inf-div')).toBe(
      fullDestination,
    )
  })

  it('moves a point indirectly through the pool without changing the side total', () => {
    let state = setSideUnassignedArtilleryPoints(stateWithAlliesFormations(), 'allies', 2)
    state = assignArtilleryPointToFormation(state, 'cca-4-arm-bde')
    state = assignArtilleryPointToFormation(state, 'cca-4-arm-bde')
    const total = sideTotal(state)

    const unassigned = unassignArtilleryPointFromFormation(state, 'cca-4-arm-bde')
    const reassigned = assignArtilleryPointToFormation(unassigned, '35-inf-div')

    expect(artilleryOf(reassigned, 'cca-4-arm-bde')).toBe(1)
    expect(artilleryOf(reassigned, '35-inf-div')).toBe(1)
    expect(poolOf(reassigned)).toBe(0)
    expect(sideTotal(reassigned)).toBe(total)
  })

  it('returns a removed formation artillery points to its side pool while preserving the side total', () => {
    let state = setSideUnassignedArtilleryPoints(stateWithAlliesFormations(), 'allies', 5)
    state = assignArtilleryPointToFormation(state, 'cca-4-arm-bde')
    state = assignArtilleryPointToFormation(state, 'cca-4-arm-bde')
    state = assignArtilleryPointToFormation(state, '35-inf-div')
    state = assignArtilleryPointToFormation(state, '35-inf-div')
    state = assignArtilleryPointToFormation(state, '35-inf-div')
    const total = sideTotal(state)
    expect(total).toBe(5)

    const removed = removeFormationFromState(state, 'cca-4-arm-bde')

    expect(poolOf(removed)).toBe(2)
    expect(artilleryOf(removed, '35-inf-div')).toBe(3)
    expect(findFormationState(removed, 'cca-4-arm-bde')).toBeNull()
    expect(sideTotal(removed)).toBe(total)
    expect(poolOf(state)).toBe(0)
    expect(sideTotal(state)).toBe(total)
  })

  it('loads saved per-formation artillery with a missing side pool defaulting to zero without enforcing conservation', () => {
    const result = loadFormationState(makeFormationRoster(), {
      version: 1,
      sides: [
        {
          id: 'allies',
          formations: [{ formationId: 'cca-4-arm-bde', artilleryPoints: 4 }],
        },
      ],
    })

    expect(result.loadable).toBe(true)
    expect(result.warning).toBeNull()
    expect(result.document.sides[0]?.unassignedArtilleryPoints).toBe(0)
    expect(result.document.sides[0]?.formations[0]?.artilleryPoints).toBe(4)
  })
})

function fullDocument(): FormationStateDocument {
  return {
    version: 1,
    sides: [
      {
        id: 'allies',
        unassignedArtilleryPoints: 2,
        formations: [
          {
            formationId: 'cca-4-arm-bde',
            fatigue: 'fresh',
            preparedDefense: true,
            msrBlockedLevel: 2,
            done: true,
            artilleryPoints: 3,
            supportUnitIds: ['10-arm-inf-bn', '602-td-bn'],
            units: [
              { unitId: '10-arm-inf-bn', status: 'in_play', steps: 4 },
              { unitId: '37-arm-bn', status: 'waiting', steps: 1 },
            ],
          },
        ],
        independents: [
          {
            unitId: '602-td-bn',
            status: 'in_play',
            steps: 2,
            assignedFormationId: 'cca-4-arm-bde',
          },
        ],
      },
      {
        id: 'germans',
        unassignedArtilleryPoints: 1,
        formations: [
          {
            formationId: '11-pz-div',
            fatigue: 4,
            preparedDefense: false,
            msrBlockedLevel: 1,
            done: false,
            artilleryPoints: 5,
            supportUnitIds: [],
            units: [
              { unitId: 'i-15-pz-bn', status: 'in_play', steps: 0 },
              { unitId: 'ii-110-inf-bn', status: 'waiting', steps: 4 },
            ],
          },
        ],
        independents: [
          {
            unitId: '959-sec-static-bn',
            status: 'waiting',
            steps: 3,
            assignedFormationId: null,
          },
        ],
      },
    ],
  }
}

describe('formation state document serialization and tolerant loading', () => {
  it('serializes a full version 1 document as an independent plain copy', () => {
    const document = fullDocument()

    const serialized = serializeFormationState(document)

    expect(serialized).toEqual(document)
    expect(serialized).not.toBe(document)
    expect(serialized.sides[0]?.formations[0]?.units).not.toBe(
      document.sides[0]?.formations[0]?.units,
    )
    expect(serialized.sides[0]?.formations[0]?.supportUnitIds).not.toBe(
      document.sides[0]?.formations[0]?.supportUnitIds,
    )
  })

  it('parses a version 1 document envelope', () => {
    const result = parseFormationStateDocument(fullDocument())

    expect(result).toMatchObject({
      ok: true,
      document: { version: 1, sides: [expect.anything(), expect.anything()] },
    })
  })

  it.each([
    ['non-object content', null, 'malformed'],
    ['a list', [{ version: 1 }], 'malformed'],
    ['missing version', { sides: [] }, 'missing-version'],
    ['unsupported version', { version: 2, sides: [] }, 'unsupported-version'],
    ['missing sides', { version: 1 }, 'malformed'],
    ['non-list sides', { version: 1, sides: {} }, 'malformed'],
  ])('rejects %s', (_label, content, reason) => {
    const result = parseFormationStateDocument(content)

    expect(result).toMatchObject({ ok: false, reason })
  })

  it.each([
    ['malformed content', 'not-an-object', 'malformed'],
    ['missing version', { sides: [] }, 'missing-version'],
    ['unsupported version', { version: 2, sides: [] }, 'unsupported-version'],
  ])('starts empty with a warning when saved content is %s', (_label, content, reason) => {
    const roster = makeFormationRoster()

    const result = loadFormationState(roster, content)

    expect(result.loadable).toBe(false)
    expect(result.document).toEqual(createEmptyFormationState(roster))
    expect(result.warning).toContain(reason === 'unsupported-version' ? '2' : 'could not be loaded')
  })

  it('round-trips a full valid version 1 document without warnings', () => {
    const result = loadFormationState(makeFormationRoster(), fullDocument())

    expect(result.loadable).toBe(true)
    expect(result.warning).toBeNull()
    expect(result.document).toEqual(fullDocument())
  })

  it('uses defaults when optional fields are missing', () => {
    const roster = makeFormationRoster()

    const result = loadFormationState(roster, {
      version: 1,
      sides: [
        {
          id: 'allies',
          formations: [{ formationId: 'cca-4-arm-bde' }],
        },
      ],
    })

    expect(result.loadable).toBe(true)
    expect(result.warning).toBeNull()
    expect(result.document.sides[0]).toEqual({
      id: 'allies',
      unassignedArtilleryPoints: 0,
      formations: [
        {
          formationId: 'cca-4-arm-bde',
          fatigue: 0,
          preparedDefense: false,
          msrBlockedLevel: 0,
          done: false,
          artilleryPoints: 0,
          supportUnitIds: [],
          units: [
            { unitId: '10-arm-inf-bn', status: 'in_play', steps: 4 },
            { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
          ],
        },
      ],
      independents: [
        {
          unitId: '602-td-bn',
          status: 'waiting',
          steps: 3,
          assignedFormationId: null,
        },
      ],
    })
    expect(result.document.sides[1]).toEqual(createEmptyFormationState(roster).sides[1])
  })

  it('skips unknown, unowned, duplicate, and other-side Support references with warnings', () => {
    const result = loadFormationState(makeFormationRoster(), {
      version: 1,
      sides: [
        {
          id: 'allies',
          formations: [
            {
              formationId: 'cca-4-arm-bde',
              supportUnitIds: [
                '10-arm-inf-bn',
                '10-arm-inf-bn',
                '1-137-inf-bn',
                'i-15-pz-bn',
                'ghost-support',
              ],
            },
            {
              formationId: '35-inf-div',
              supportUnitIds: ['10-arm-inf-bn', '1-137-inf-bn'],
            },
          ],
          independents: [],
        },
      ],
    })

    expect(result.loadable).toBe(true)
    expect(result.document.sides[0]?.formations[0]?.supportUnitIds).toEqual(['10-arm-inf-bn'])
    expect(result.document.sides[0]?.formations[1]?.supportUnitIds).toEqual(['1-137-inf-bn'])
    expect(result.warning).toContain('10-arm-inf-bn')
    expect(result.warning).toContain('1-137-inf-bn')
    expect(result.warning).toContain('i-15-pz-bn')
    expect(result.warning).toContain('ghost-support')
  })

  it('skips unknown entries, keeps valid state, and reports what could not be matched', () => {
    const result = loadFormationState(makeFormationRoster(), {
      version: 1,
      sides: [
        {
          id: 'allies',
          unassignedArtilleryPoints: 2,
          formations: [
            {
              formationId: 'cca-4-arm-bde',
              artilleryPoints: 9,
              supportUnitIds: ['10-arm-inf-bn', 'ghost-support', '602-td-bn'],
              units: [
                { unitId: '10-arm-inf-bn', status: 'waiting', steps: 2 },
                { unitId: 'ghost-unit', status: 'in_play', steps: 1 },
              ],
            },
            { formationId: 'ghost-formation', units: [] },
          ],
          independents: [
            {
              unitId: '602-td-bn',
              status: 'in_play',
              steps: 2,
              assignedFormationId: 'ghost-formation',
            },
          ],
        },
        { id: 'ghost-side', unassignedArtilleryPoints: 1, formations: [], independents: [] },
      ],
    })

    expect(result.loadable).toBe(true)
    expect(result.document.sides).toHaveLength(2)
    expect(result.document.sides[0]?.formations).toEqual([
      {
        formationId: 'cca-4-arm-bde',
        fatigue: 0,
        preparedDefense: false,
        msrBlockedLevel: 0,
        done: false,
        artilleryPoints: 5,
        supportUnitIds: [],
        units: [
          { unitId: '10-arm-inf-bn', status: 'waiting', steps: 2 },
          { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
        ],
      },
    ])
    expect(result.document.sides[0]?.independents).toEqual([
      {
        unitId: '602-td-bn',
        status: 'in_play',
        steps: 2,
        assignedFormationId: null,
      },
    ])
    expect(result.warning).toContain('ghost-side')
    expect(result.warning).toContain('ghost-formation')
    expect(result.warning).toContain('ghost-unit')
    expect(result.warning).toContain('ghost-support')
    expect(result.warning).toContain('602-td-bn')
    expect(result.warning).toContain('10-arm-inf-bn')
  })

  it('normalizes a saved waiting independent assignment to unassigned with a warning', () => {
    const result = loadFormationState(makeFormationRoster(), {
      version: 1,
      sides: [
        {
          id: 'allies',
          formations: [{ formationId: 'cca-4-arm-bde' }],
          independents: [
            {
              unitId: '602-td-bn',
              status: 'waiting',
              steps: 2,
              assignedFormationId: 'cca-4-arm-bde',
            },
          ],
        },
      ],
    })

    expect(result.loadable).toBe(true)
    expect(result.document.sides[0]?.independents).toEqual([
      {
        unitId: '602-td-bn',
        status: 'waiting',
        steps: 2,
        assignedFormationId: null,
      },
    ])
    expect(result.warning).toContain('602-td-bn')
  })

  it('saves and loads independent status, steps, and assignment through version 1', () => {
    const document = fullDocument()
    const serialized = serializeFormationState(document)
    const loaded = loadFormationState(makeFormationRoster(), serialized)

    expect(loaded.loadable).toBe(true)
    expect(loaded.warning).toBeNull()
    expect(loaded.document.sides[0]?.independents).toEqual([
      {
        unitId: '602-td-bn',
        status: 'in_play',
        steps: 2,
        assignedFormationId: 'cca-4-arm-bde',
      },
    ])
    expect(loaded.document).toEqual(document)
  })

  it('skips unknown or duplicate independent ids with warnings and defaults missing independents', () => {
    const result = loadFormationState(makeFormationRoster(), {
      version: 1,
      sides: [
        {
          id: 'allies',
          independents: [
            { unitId: 'ghost-independent', status: 'in_play', steps: 1 },
            { unitId: '602-td-bn', status: 'in_play', steps: 2, assignedFormationId: null },
            { unitId: '602-td-bn', status: 'in_play', steps: 1, assignedFormationId: null },
          ],
        },
        { id: 'germans' },
      ],
    })

    expect(result.loadable).toBe(true)
    expect(result.document.sides[0]?.independents).toEqual([
      {
        unitId: '602-td-bn',
        status: 'in_play',
        steps: 2,
        assignedFormationId: null,
      },
    ])
    expect(result.document.sides[1]?.independents).toEqual([
      {
        unitId: '959-sec-static-bn',
        status: 'waiting',
        steps: 3,
        assignedFormationId: null,
      },
    ])
    expect(result.warning).toContain('ghost-independent')
    expect(result.warning).toContain('602-td-bn')
  })

  it('skips saved Support references to unassigned, waiting, and unknown independent units with warnings', () => {
    const result = loadFormationState(makeFormationRoster(), {
      version: 1,
      sides: [
        {
          id: 'allies',
          formations: [
            {
              formationId: 'cca-4-arm-bde',
              supportUnitIds: [
                '10-arm-inf-bn',
                '602-td-bn',
                'ghost-independent',
              ],
            },
          ],
          independents: [
            {
              unitId: '602-td-bn',
              status: 'waiting',
              steps: 2,
              assignedFormationId: null,
            },
          ],
        },
      ],
    })

    expect(result.loadable).toBe(true)
    expect(result.document.sides[0]?.formations[0]?.supportUnitIds).toEqual(['10-arm-inf-bn'])
    expect(result.warning).toContain('602-td-bn')
    expect(result.warning).toContain('ghost-independent')

    const unassigned = loadFormationState(makeFormationRoster(), {
      version: 1,
      sides: [
        {
          id: 'allies',
          formations: [
            {
              formationId: 'cca-4-arm-bde',
              supportUnitIds: ['602-td-bn'],
            },
          ],
          independents: [
            {
              unitId: '602-td-bn',
              status: 'in_play',
              steps: 2,
              assignedFormationId: null,
            },
          ],
        },
      ],
    })
    expect(unassigned.document.sides[0]?.formations[0]?.supportUnitIds).toEqual([])
    expect(unassigned.warning).toContain('602-td-bn')

    const assignedOther = loadFormationState(makeFormationRoster(), {
      version: 1,
      sides: [
        {
          id: 'allies',
          formations: [
            { formationId: 'cca-4-arm-bde', supportUnitIds: ['602-td-bn'] },
            { formationId: '35-inf-div' },
          ],
          independents: [
            {
              unitId: '602-td-bn',
              status: 'in_play',
              steps: 2,
              assignedFormationId: '35-inf-div',
            },
          ],
        },
      ],
    })
    expect(assignedOther.document.sides[0]?.formations[0]?.supportUnitIds).toEqual([])
    expect(assignedOther.warning).toContain('602-td-bn')
  })

  it('skips saved Support references to waiting intrinsic units with a warning', () => {
    const result = loadFormationState(makeFormationRoster(), {
      version: 1,
      sides: [
        {
          id: 'allies',
          formations: [
            {
              formationId: 'cca-4-arm-bde',
              supportUnitIds: ['10-arm-inf-bn', '37-arm-bn'],
              units: [
                { unitId: '10-arm-inf-bn', status: 'waiting', steps: 2 },
                { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
              ],
            },
          ],
          independents: [],
        },
      ],
    })

    expect(result.loadable).toBe(true)
    expect(result.document.sides[0]?.formations[0]?.supportUnitIds).toEqual(['37-arm-bn'])
    expect(result.document.sides[0]?.formations[0]?.units).toEqual([
      { unitId: '10-arm-inf-bn', status: 'waiting', steps: 2 },
      { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
    ])
    expect(result.warning).toContain('10-arm-inf-bn')
  })
})

describe('derived Dead Pool', () => {
  const roster = makeFormationRoster()
  const rosterFormation = (formationId: string) =>
    roster.sides.flatMap((side) => side.formations).find((formation) => formation.id === formationId)!
  const rosterIndependent = (sideId: string, unitId: string) =>
    roster.sides
      .find((side) => side.id === sideId)!
      .independents.find((unit) => unit.id === unitId)!

  function stateWithFormations(formationIds: string[], sourceRoster = roster): FormationStateDocument {
    let state = createEmptyFormationState(sourceRoster)
    for (const formationId of formationIds) {
      state = addFormationToState(state, sourceRoster, formationId)
    }
    return state
  }

  function poolFor(
    state: FormationStateDocument,
    sideId = 'allies',
    sourceRoster = roster,
  ) {
    const rosterSide = sourceRoster.sides.find((side) => side.id === sideId)!
    const sideState = state.sides.find((side) => side.id === sideId)!
    return deriveDeadPoolForSide(rosterSide, sideState.formations, sideState.independents)
  }

  it('derives in-play intrinsic and independent units with zero steps, names, origins, and steps', () => {
    let state = stateWithFormations(['cca-4-arm-bde', '35-inf-div', '11-pz-div'])
    state = setFormationUnitSteps(
      state,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      rosterFormation('cca-4-arm-bde'),
    )
    state = setIndependentUnitSteps(
      state,
      'allies',
      '602-td-bn',
      0,
      rosterIndependent('allies', '602-td-bn'),
    )
    state = setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play')
    state = setIndependentUnitSteps(
      state,
      'germans',
      '959-sec-static-bn',
      0,
      rosterIndependent('germans', '959-sec-static-bn'),
    )
    state = setIndependentUnitStatus(state, 'germans', '959-sec-static-bn', 'in_play')

    expect(poolFor(state, 'allies')).toEqual([
      {
        unitId: '10-arm-inf-bn',
        name: '10 Arm Inf Bn',
        source: 'intrinsic',
        origin: 'CCA/4 Arm Bde',
        steps: 0,
        formationId: 'cca-4-arm-bde',
        startingSteps: 4,
      },
      {
        unitId: '602-td-bn',
        name: '602 TD Bn',
        source: 'independent',
        origin: 'Independent',
        steps: 0,
        formationId: null,
        startingSteps: 3,
      },
    ])
    expect(poolFor(state, 'germans')).toEqual([
      {
        unitId: '959-sec-static-bn',
        name: '959 Sec Static Bn',
        source: 'independent',
        origin: 'Independent',
        steps: 0,
        formationId: null,
        startingSteps: 3,
      },
    ])

    const assigned = assignIndependentUnitToFormation(state, 'allies', '602-td-bn', 'cca-4-arm-bde')
    expect(poolFor(assigned, 'allies')).toEqual(poolFor(state, 'allies'))
  })

  it('excludes waiting units and formations not held in state', () => {
    const rosterWithZeroUnselected = makeFormationRoster()
    rosterWithZeroUnselected.sides[0]!.formations[1]!.units[0]!.steps = 0
    let state = stateWithFormations(['cca-4-arm-bde'], rosterWithZeroUnselected)
    state = setFormationUnitSteps(
      state,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      rosterWithZeroUnselected.sides[0]!.formations[0]!,
    )
    state = setFormationUnitStatus(state, 'cca-4-arm-bde', '10-arm-inf-bn', 'waiting')
    state = setIndependentUnitSteps(
      state,
      'allies',
      '602-td-bn',
      0,
      rosterWithZeroUnselected.sides[0]!.independents[0]!,
    )

    expect(poolFor(state, 'allies', rosterWithZeroUnselected)).toEqual([])

    const withWaitingIntrinsicInPlay = setFormationUnitStatus(
      state,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      'in_play',
    )
    expect(poolFor(withWaitingIntrinsicInPlay, 'allies', rosterWithZeroUnselected).map((entry) => entry.unitId)).toEqual([
      '10-arm-inf-bn',
    ])

    const withIndependentInPlay = setIndependentUnitStatus(
      withWaitingIntrinsicInPlay,
      'allies',
      '602-td-bn',
      'in_play',
    )
    expect(poolFor(withIndependentInPlay, 'allies', rosterWithZeroUnselected).map((entry) => entry.unitId)).toEqual([
      '10-arm-inf-bn',
      '602-td-bn',
    ])
  })

  it('removes units from the derived pool when steps are restored above zero', () => {
    let state = stateWithFormations(['cca-4-arm-bde'])
    state = setFormationUnitSteps(
      state,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      rosterFormation('cca-4-arm-bde'),
    )
    state = setIndependentUnitSteps(
      state,
      'allies',
      '602-td-bn',
      0,
      rosterIndependent('allies', '602-td-bn'),
    )
    state = setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play')
    expect(poolFor(state).map((entry) => entry.unitId)).toEqual(['10-arm-inf-bn', '602-td-bn'])

    let restored = adjustFormationUnitSteps(
      state,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      1,
      rosterFormation('cca-4-arm-bde'),
    )
    expect(poolFor(restored).map((entry) => entry.unitId)).toEqual(['602-td-bn'])
    restored = adjustIndependentUnitSteps(
      restored,
      'allies',
      '602-td-bn',
      1,
      rosterIndependent('allies', '602-td-bn'),
    )
    expect(poolFor(restored)).toEqual([])
    expect(restored.sides[0]?.formations[0]?.units[0]?.steps).toBe(1)
    expect(restored.sides[0]?.independents[0]?.steps).toBe(1)
  })

  it('removes intrinsic dead entries with their formation while keeping unassigned dead independents', () => {
    let state = stateWithFormations(['cca-4-arm-bde'])
    state = setFormationUnitSteps(
      state,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      rosterFormation('cca-4-arm-bde'),
    )
    state = setIndependentUnitSteps(
      state,
      'allies',
      '602-td-bn',
      0,
      rosterIndependent('allies', '602-td-bn'),
    )
    state = setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play')
    state = assignIndependentUnitToFormation(state, 'allies', '602-td-bn', 'cca-4-arm-bde')

    const removed = removeFormationFromState(state, 'cca-4-arm-bde')

    expect(poolFor(removed)).toEqual([
      {
        unitId: '602-td-bn',
        name: '602 TD Bn',
        source: 'independent',
        origin: 'Independent',
        steps: 0,
        formationId: null,
        startingSteps: 3,
      },
    ])
    expect(removed.sides[0]?.independents[0]).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 0,
      assignedFormationId: null,
    })
  })

  it('does not persist Dead Pool fields and survives save/load solely through unit state', () => {
    let state = stateWithFormations(['cca-4-arm-bde'])
    state = setFormationUnitSteps(
      state,
      'cca-4-arm-bde',
      '10-arm-inf-bn',
      0,
      rosterFormation('cca-4-arm-bde'),
    )
    state = setFormationUnitSteps(
      state,
      'cca-4-arm-bde',
      '37-arm-bn',
      0,
      rosterFormation('cca-4-arm-bde'),
    )
    state = setFormationUnitStatus(state, 'cca-4-arm-bde', '37-arm-bn', 'waiting')
    state = setIndependentUnitSteps(
      state,
      'allies',
      '602-td-bn',
      0,
      rosterIndependent('allies', '602-td-bn'),
    )
    state = setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play')

    const serialized = serializeFormationState(state)

    expect(serialized).toEqual(state)
    expect(Object.keys(serialized.sides[0]!)).toEqual([
      'id',
      'unassignedArtilleryPoints',
      'formations',
      'independents',
    ])
    expect(Object.keys(serialized.sides[0]!.formations[0]!)).toEqual([
      'formationId',
      'fatigue',
      'preparedDefense',
      'msrBlockedLevel',
      'done',
      'artilleryPoints',
      'supportUnitIds',
      'units',
    ])
    expect(Object.keys(serialized.sides[0]!.formations[0]!.units[0]!)).toEqual([
      'unitId',
      'status',
      'steps',
    ])
    expect(JSON.stringify(serialized)).not.toContain('deadPool')

    const loaded = loadFormationState(roster, serialized)
    expect(loaded.loadable).toBe(true)
    expect(loaded.warning).toBeNull()
    expect(loaded.document).toEqual(state)
    expect(poolFor(loaded.document).map((entry) => [entry.unitId, entry.origin, entry.steps])).toEqual([
      ['10-arm-inf-bn', 'CCA/4 Arm Bde', 0],
      ['602-td-bn', 'Independent', 0],
    ])
  })

  it('derives the Dead Pool from valid loaded unit state while tolerating unknown references', () => {
    const result = loadFormationState(roster, {
      version: 1,
      sides: [
        {
          id: 'allies',
          formations: [
            {
              formationId: 'ghost-formation',
              units: [{ unitId: 'ghost-unit', status: 'in_play', steps: 0 }],
            },
            {
              formationId: 'cca-4-arm-bde',
              units: [
                { unitId: '10-arm-inf-bn', status: 'in_play', steps: 0 },
                { unitId: '37-arm-bn', status: 'waiting', steps: 0 },
                { unitId: 'ghost-unit', status: 'in_play', steps: 0 },
              ],
            },
          ],
          independents: [
            { unitId: 'ghost-independent', status: 'in_play', steps: 0 },
            { unitId: '602-td-bn', status: 'in_play', steps: 0, assignedFormationId: null },
          ],
        },
      ],
    })

    expect(result.loadable).toBe(true)
    expect(result.warning).toContain('ghost-formation')
    expect(result.warning).toContain('ghost-unit')
    expect(result.warning).toContain('ghost-independent')
    expect(poolFor(result.document).map((entry) => entry.unitId)).toEqual([
      '10-arm-inf-bn',
      '602-td-bn',
    ])
  })
})
