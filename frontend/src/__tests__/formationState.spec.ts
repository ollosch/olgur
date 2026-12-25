import { describe, expect, it } from 'vitest'
import {
  addFormationToState,
  clearDone,
  createEmptyFormationState,
  findFormationState,
  formationStepTotals,
  loadFormationState,
  parseFormationStateDocument,
  removeFormationFromState,
  serializeFormationState,
  setFormationArtilleryPoints,
  setFormationDone,
  setFormationFatigue,
  setFormationMsrBlockedLevel,
  setFormationPreparedDefense,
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

    const withArtillery = setFormationArtilleryPoints(withDone, 'cca-4-arm-bde', 3)
    expect(formationOf(withArtillery).artilleryPoints).toBe(3)
    expect(formationOf(withDone).artilleryPoints).toBe(0)

    expect(withArtillery).not.toBe(withDone)
    expect(withFatigue.sides[1]).toBe(state.sides[1])
  })

  it('clamps formation artillery points between zero and the cap', () => {
    const state = addFormation()

    expect(formationOf(setFormationArtilleryPoints(state, 'cca-4-arm-bde', -2)).artilleryPoints).toBe(
      0,
    )
    expect(formationOf(setFormationArtilleryPoints(state, 'cca-4-arm-bde', 9)).artilleryPoints).toBe(
      5,
    )
    expect(formationOf(setFormationArtilleryPoints(state, 'cca-4-arm-bde', 5)).artilleryPoints).toBe(
      5,
    )
  })

  it('returns the same state for unknown formations and unchanged marker values', () => {
    const state = addFormation()

    expect(setFormationFatigue(state, 'missing', 'fresh')).toBe(state)
    expect(setFormationPreparedDefense(state, 'missing', true)).toBe(state)
    expect(setFormationMsrBlockedLevel(state, 'missing', 1)).toBe(state)
    expect(setFormationDone(state, 'missing', true)).toBe(state)
    expect(setFormationArtilleryPoints(state, 'missing', 2)).toBe(state)
    expect(setFormationFatigue(state, 'cca-4-arm-bde', 0)).toBe(state)
    expect(setFormationPreparedDefense(state, 'cca-4-arm-bde', false)).toBe(state)
    expect(setFormationMsrBlockedLevel(state, 'cca-4-arm-bde', 0)).toBe(state)
    expect(setFormationDone(state, 'cca-4-arm-bde', false)).toBe(state)
    expect(setFormationArtilleryPoints(state, 'cca-4-arm-bde', 0)).toBe(state)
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
        supportUnitIds: ['10-arm-inf-bn'],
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
  })
})
