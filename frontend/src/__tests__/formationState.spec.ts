import { describe, expect, it } from 'vitest'
import {
  addFormationToState,
  createEmptyFormationState,
  findFormationState,
  formationStepTotals,
  removeFormationFromState,
} from '@/lib/formationState'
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
