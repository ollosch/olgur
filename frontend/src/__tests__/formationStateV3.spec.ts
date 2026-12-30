import { describe, expect, it } from 'vitest'
import {
  addFormationToState,
  assignIndependentUnitToFormation,
  createEmptyFormationState,
  createFormationFolder,
  deleteFormationFolder,
  formationFolderSummaries,
  formationFolderSummary,
  formationsInFolder,
  loadFormationState,
  parseFormationStateDocument,
  removeFormationFromState,
  renameFormationFolder,
  serializeFormationState,
  setFormationFatigue,
  setFormationFolder,
  setIndependentUnitStatus,
} from '@/tools/formation-manager/lib/formationState'
import type { FormationRoster } from '@/tools/formation-manager/types'
import { makeFormationRoster } from './helpers/formationFixtures'

describe('formation state v3 embedded roster snapshot', () => {
  it('creates an empty version 3 state with a self-contained roster snapshot and folders', () => {
    const roster = makeFormationRoster()

    const state = createEmptyFormationState(roster)

    expect(state.version).toBe(3)
    expect(state.roster).toEqual(roster)
    expect(state.roster).not.toBe(roster)
    expect(state.sides).toEqual([
      {
        id: 'allies',
        unassignedArtilleryPoints: 0,
        folders: [],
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
        folders: [],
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
    ])
  })

  it('adds a formation with no folder membership', () => {
    const roster = makeFormationRoster()
    const state = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')

    expect(state.sides[0]?.formations[0]?.folder).toBeNull()
  })

  it('round-trips version 3 documents with the embedded roster snapshot', () => {
    const roster = makeFormationRoster()
    let state = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    state = setFormationFatigue(state, 'cca-4-arm-bde', 2)
    state.sides[0]!.folders = ['Reserve']
    state.sides[0]!.formations[0]!.folder = 'Reserve'

    const serialized = serializeFormationState(state)
    expect(serialized).toEqual(state)
    expect(serialized).not.toBe(state)
    expect(serialized.roster).not.toBe(state.roster)
    expect(serialized.roster.sides[0]?.formations[0]?.units).not.toBe(
      state.roster.sides[0]?.formations[0]?.units,
    )
    expect(serialized.roster.sides[0]?.formations[0]?.units[1]?.supportType).toBe('red')
    expect(serialized.roster.sides[0]?.formations[0]?.units[0]?.supportType).toBeNull()
    expect(serialized.roster.sides[0]?.independents[0]?.supportType).toBe('red')

    const loaded = loadFormationState(roster, serialized)
    expect(loaded.loadable).toBe(true)
    expect(loaded.warning).toBeNull()
    expect(loaded.document).toEqual(state)
  })

  it('uses the embedded snapshot as authoritative when loading state', () => {
    const activeRoster = makeFormationRoster()
    const savedRoster: FormationRoster = makeFormationRoster()
    savedRoster.id = 'saved-roster'
    savedRoster.name = 'Saved Snapshot'
    savedRoster.sides[0]!.formations[0]!.name = 'Snapshot Formation'
    savedRoster.sides[0]!.formations[0]!.units[0]!.steps = 5
    savedRoster.sides[0]!.formations[0]!.units[0]!.hasAv = true
    savedRoster.sides[0]!.formations[0]!.units[0]!.supportType = 'limited'

    const saved = addFormationToState(
      createEmptyFormationState(savedRoster),
      savedRoster,
      'cca-4-arm-bde',
    )
    const loaded = loadFormationState(activeRoster, serializeFormationState(saved))

    expect(loaded.loadable).toBe(true)
    expect(loaded.warning).toBeNull()
    expect(loaded.document.roster).toEqual(savedRoster)
    expect(loaded.document.roster.sides[0]?.formations[0]?.units[0]?.supportType).toBe(
      'limited',
    )
    expect(loaded.document.sides[0]?.formations[0]?.units).toEqual([
      { unitId: '10-arm-inf-bn', status: 'in_play', steps: 5 },
      { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
    ])
  })

  it('rejects version 2, version 1, and malformed snapshots with a tolerant-load warning', () => {
    const roster = makeFormationRoster()

    const versionTwo = loadFormationState(roster, {
      version: 2,
      sides: [],
    })
    expect(versionTwo.loadable).toBe(false)
    expect(versionTwo.warning).toContain('version 2')
    expect(versionTwo.document).toEqual(createEmptyFormationState(roster))

    const versionOne = loadFormationState(roster, {
      version: 1,
      sides: [],
    })
    expect(versionOne.loadable).toBe(false)
    expect(versionOne.warning).toContain('version 1')
    expect(versionOne.document).toEqual(createEmptyFormationState(roster))

    const malformedSnapshot = loadFormationState(roster, {
      version: 3,
      roster: { id: 'broken' },
      sides: [],
    })
    expect(malformedSnapshot.loadable).toBe(false)
    expect(malformedSnapshot.warning).toContain('roster snapshot')
    expect(malformedSnapshot.document).toEqual(createEmptyFormationState(roster))

    expect(parseFormationStateDocument({ version: 2, roster, sides: [] })).toMatchObject({
      ok: false,
      reason: 'unsupported-version',
    })
    expect(parseFormationStateDocument({ version: 3, sides: [] })).toMatchObject({
      ok: false,
      reason: 'malformed',
    })
  })
})

describe('formation folders', () => {
  function stateWithTwoAlliedFormations() {
    const roster = makeFormationRoster()
    let state = createEmptyFormationState(roster)
    state = addFormationToState(state, roster, 'cca-4-arm-bde')
    state = addFormationToState(state, roster, '35-inf-div')
    return { roster, state }
  }

  function alliesFolders(state: ReturnType<typeof createEmptyFormationState>) {
    return state.sides.find((side) => side.id === 'allies')?.folders
  }

  it('creates folders with unique non-empty trimmed names in order and rejects invalid input', () => {
    const { state } = stateWithTwoAlliedFormations()

    let next = createFormationFolder(state, 'allies', '  Reserve  ')
    next = createFormationFolder(next, 'allies', 'Vanguard')
    next = createFormationFolder(next, 'germans', 'Defense')
    expect(alliesFolders(next)).toEqual(['Reserve', 'Vanguard'])
    expect(next.sides[1]?.folders).toEqual(['Defense'])
    expect(alliesFolders(state)).toEqual([])

    expect(createFormationFolder(next, 'allies', 'Reserve')).toBe(next)
    expect(createFormationFolder(next, 'allies', '   ')).toBe(next)
    expect(createFormationFolder(next, 'allies', '')).toBe(next)
    expect(createFormationFolder(next, 'missing', 'Reserve')).toBe(next)
  })

  it('renames folder memberships while preserving folder order and rejects conflicts', () => {
    const { state } = stateWithTwoAlliedFormations()
    let next = createFormationFolder(state, 'allies', 'Reserve')
    next = createFormationFolder(next, 'allies', 'Vanguard')
    next = setFormationFolder(next, 'cca-4-arm-bde', 'Reserve')
    next = setFormationFolder(next, '35-inf-div', 'Vanguard')

    const renamed = renameFormationFolder(next, 'allies', 'Reserve', 'Line')
    expect(alliesFolders(renamed)).toEqual(['Line', 'Vanguard'])
    expect(renamed.sides[0]?.formations.map((formation) => formation.folder)).toEqual([
      'Line',
      'Vanguard',
    ])
    expect(renameFormationFolder(next, 'allies', 'Reserve', 'Vanguard')).toBe(next)
    expect(renameFormationFolder(next, 'allies', 'Reserve', '  ')).toBe(next)
    expect(renameFormationFolder(next, 'allies', 'Missing', 'Other')).toBe(next)
    expect(renameFormationFolder(next, 'allies', 'Reserve', 'Reserve')).toBe(next)
    expect(renameFormationFolder(next, 'missing', 'Reserve', 'Other')).toBe(next)
  })

  it('deletes a folder, moves its formations to Unfiled, and keeps empty folders until deleted', () => {
    const { state } = stateWithTwoAlliedFormations()
    let next = createFormationFolder(state, 'allies', 'Reserve')
    next = createFormationFolder(next, 'allies', 'Empty')
    next = setFormationFolder(next, 'cca-4-arm-bde', 'Reserve')

    const deleted = deleteFormationFolder(next, 'allies', 'Reserve')
    expect(alliesFolders(deleted)).toEqual(['Empty'])
    expect(deleted.sides[0]?.formations[0]?.folder).toBeNull()
    expect(deleteFormationFolder(next, 'allies', 'Missing')).toBe(next)
    expect(deleteFormationFolder(next, 'missing', 'Reserve')).toBe(next)

    const deletedEmpty = deleteFormationFolder(deleted, 'allies', 'Empty')
    expect(alliesFolders(deletedEmpty)).toEqual([])
  })

  it('assigns and unassigns formations while tolerating unknown targets', () => {
    const { state } = stateWithTwoAlliedFormations()
    const next = createFormationFolder(state, 'allies', 'Reserve')

    const assigned = setFormationFolder(next, 'cca-4-arm-bde', 'Reserve')
    expect(assigned.sides[0]?.formations[0]?.folder).toBe('Reserve')
    expect(next.sides[0]?.formations[0]?.folder).toBeNull()
    expect(setFormationFolder(assigned, 'cca-4-arm-bde', 'Reserve')).toBe(assigned)
    expect(setFormationFolder(assigned, 'cca-4-arm-bde', 'Missing')).toBe(assigned)
    expect(setFormationFolder(assigned, 'missing', 'Reserve')).toBe(assigned)

    const unassigned = setFormationFolder(assigned, 'cca-4-arm-bde', null)
    expect(unassigned.sides[0]?.formations[0]?.folder).toBeNull()
    expect(setFormationFolder(assigned, 'cca-4-arm-bde', null)).not.toBe(assigned)

    const removed = removeFormationFromState(assigned, 'cca-4-arm-bde')
    expect(removed.sides[0]?.folders).toEqual(['Reserve'])
    const readded = addFormationToState(removed, makeFormationRoster(), 'cca-4-arm-bde')
    expect(readded.sides[0]?.formations[0]?.folder).toBeNull()
  })

  it('computes folder assignment and summary counts including Unfiled and assigned independents', () => {
    const roster = makeFormationRoster()
    let state = createEmptyFormationState(roster)
    state = addFormationToState(state, roster, 'cca-4-arm-bde')
    state = addFormationToState(state, roster, '35-inf-div')
    state = createFormationFolder(state, 'allies', 'Spearhead')
    state = createFormationFolder(state, 'allies', 'Empty')
    state = setFormationFolder(state, 'cca-4-arm-bde', 'Spearhead')
    state = setIndependentUnitStatus(state, 'allies', '602-td-bn', 'in_play')
    state = assignIndependentUnitToFormation(
      state,
      'allies',
      '602-td-bn',
      'cca-4-arm-bde',
      roster.sides[0]!.independents[0]!,
    )

    const rosterSide = roster.sides[0]!
    const side = state.sides[0]!
    expect(formationsInFolder(side, 'Spearhead').map((formation) => formation.formationId)).toEqual([
      'cca-4-arm-bde',
    ])
    expect(formationsInFolder(side, null).map((formation) => formation.formationId)).toEqual([
      '35-inf-div',
    ])

    // CCA: 2 in-play intrinsic units plus assigned 602; 10 non-AV 4/4 + 37 AV 3/3 + 602 AV 3/3.
    expect(formationFolderSummary(rosterSide, side, 'Spearhead')).toEqual({
      folder: 'Spearhead',
      formationCount: 1,
      unitCount: 3,
      steps: 10,
      startingSteps: 10,
      av: { steps: 6, startingSteps: 6 },
      nonAv: { steps: 4, startingSteps: 4 },
    })
    // 35: 1 in-play intrinsic unit, 1/137 non-AV 6/6.
    expect(formationFolderSummary(rosterSide, side, null)).toEqual({
      folder: null,
      formationCount: 1,
      unitCount: 1,
      steps: 6,
      startingSteps: 6,
      av: { steps: 0, startingSteps: 0 },
      nonAv: { steps: 6, startingSteps: 6 },
    })
    expect(formationFolderSummary(rosterSide, side, 'Empty')).toEqual({
      folder: 'Empty',
      formationCount: 0,
      unitCount: 0,
      steps: 0,
      startingSteps: 0,
      av: { steps: 0, startingSteps: 0 },
      nonAv: { steps: 0, startingSteps: 0 },
    })
    expect(formationFolderSummaries(rosterSide, side).map((summary) => summary.folder)).toEqual([
      'Spearhead',
      'Empty',
      null,
    ])
  })

  it('loads folders tolerantly, defaults missing optional fields, and warns on malformed entries', () => {
    const roster = makeFormationRoster()
    const result = loadFormationState(roster, {
      version: 3,
      roster,
      sides: [
        {
          id: 'allies',
          folders: [' Reserve ', 'Reserve', '', 'Vanguard', 3],
          formations: [
            { formationId: 'cca-4-arm-bde', folder: 'Vanguard' },
            { formationId: '35-inf-div', folder: 'Unknown' },
          ],
        },
        {
          id: 'germans',
          formations: [{ formationId: '11-pz-div', folder: ['A', 'B'] }],
        },
      ],
    })

    expect(result.loadable).toBe(true)
    expect(result.document.sides[0]?.folders).toEqual(['Reserve', 'Vanguard'])
    expect(result.document.sides[0]?.formations.map((formation) => formation.folder)).toEqual([
      'Vanguard',
      null,
    ])
    expect(result.document.sides[1]?.folders).toEqual([])
    expect(result.document.sides[1]?.formations[0]?.folder).toBeNull()
    expect(result.warning).toContain('duplicate folder "Reserve"')
    expect(result.warning).toContain('Unknown')
    expect(result.warning).toContain('duplicate folder assignment')
  })

  it('defaults missing folder fields to none', () => {
    const roster = makeFormationRoster()
    const result = loadFormationState(roster, {
      version: 3,
      roster,
      sides: [{ id: 'allies', formations: [{ formationId: 'cca-4-arm-bde' }] }],
    })

    expect(result.loadable).toBe(true)
    expect(result.warning).toBeNull()
    expect(result.document.sides[0]?.folders).toEqual([])
    expect(result.document.sides[0]?.formations[0]?.folder).toBeNull()
  })
})
