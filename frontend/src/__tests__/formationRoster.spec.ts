import { describe, expect, it } from 'vitest'
import { findRosterFormation, parseFormationRoster } from '@/lib/formationRoster'
import { makeFormationRoster } from './helpers/formationFixtures'

describe('formation roster parsing', () => {
  it('parses a normalized roster record preserving sides, formations, independents, and units', () => {
    const roster = makeFormationRoster()

    const parsed = parseFormationRoster(JSON.parse(JSON.stringify(roster)))

    expect(parsed).toEqual(roster)
    expect(parsed?.sides[0]?.independents).toEqual([
      { id: '602-td-bn', name: '602 TD Bn', steps: 3 },
    ])
  })

  it('finds a roster formation and its side by roster-wide formation id', () => {
    const roster = makeFormationRoster()

    const found = findRosterFormation(roster, '11-pz-div')

    expect(found?.side.id).toBe('germans')
    expect(found?.formation.name).toBe('11 Pz Div')
    expect(findRosterFormation(roster, 'missing')).toBeNull()
  })

  it.each([
    ['non-object content', null],
    ['missing name', { id: 'arracourt', sides: [] }],
    ['missing sides', { id: 'arracourt', name: 'Arracourt' }],
    [
      'invalid unit steps',
      {
        id: 'arracourt',
        name: 'Arracourt',
        sides: [
          {
            id: 'allies',
            name: 'Allies',
            formations: [
              {
                id: 'f1',
                name: 'Formation 1',
                units: [{ id: 'u1', name: 'Unit 1', steps: -1 }],
              },
            ],
            independents: [],
          },
        ],
      },
    ],
    [
      'duplicate formation ids across sides',
      {
        id: 'arracourt',
        name: 'Arracourt',
        sides: [
          {
            id: 'allies',
            name: 'Allies',
            formations: [{ id: 'f1', name: 'Formation 1', units: [] }],
            independents: [],
          },
          {
            id: 'germans',
            name: 'Germans',
            formations: [{ id: 'f1', name: 'Formation 2', units: [] }],
            independents: [],
          },
        ],
      },
    ],
    [
      'unit id collision with an independent on the same side',
      {
        id: 'arracourt',
        name: 'Arracourt',
        sides: [
          {
            id: 'allies',
            name: 'Allies',
            formations: [
              {
                id: 'f1',
                name: 'Formation 1',
                units: [{ id: 'shared', name: 'Unit 1', steps: 2 }],
              },
            ],
            independents: [{ id: 'shared', name: 'Independent 1', steps: 2 }],
          },
        ],
      },
    ],
  ])('rejects %s', (_label, content) => {
    expect(parseFormationRoster(content)).toBeNull()
  })
})
