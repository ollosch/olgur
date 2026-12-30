import { describe, expect, it } from 'vitest'
import {
  findRosterFormation,
  parseFormationRoster,
  snapshotFormationRoster,
  sortByFormationName,
} from '@/tools/formation-manager/lib/formationRoster'
import { makeFormationRoster } from './helpers/formationFixtures'

function singleFormationRoster(
  formationOverrides: Record<string, unknown>,
  unitOverrides: Record<string, unknown> = {},
  independentOverrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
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
            color: '#234dab',
            intrinsicArtillery: 2,
            units: [{ id: 'u1', name: 'Unit 1', steps: 4, ...unitOverrides }],
            ...formationOverrides,
          },
        ],
        independents: [{ id: 'i1', name: 'Independent 1', steps: 3, ...independentOverrides }],
      },
    ],
  }
}

describe('formation roster parsing', () => {
  it('parses a normalized roster record preserving sides, formations, independents, and units', () => {
    const roster = makeFormationRoster()

    const parsed = parseFormationRoster(JSON.parse(JSON.stringify(roster)))

    expect(parsed).toEqual(roster)
    expect(parsed?.sides[0]?.independents).toEqual([
      {
        id: '602-td-bn',
        name: '602 TD Bn',
        steps: 3,
        hasAv: true,
        supportOnly: false,
        static: false,
        supportType: 'red',
      },
    ])
  })

  it('parses formation colour, intrinsic artillery, and unit flags', () => {
    const content = {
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
              color: '#234dab',
              intrinsicArtillery: 2,
              units: [
                {
                  id: 'u1',
                  name: 'Unit 1',
                  steps: 4,
                  hasAv: true,
                  supportOnly: true,
                  static: true,
                  supportType: 'limited',
                },
              ],
            },
          ],
          independents: [
            {
              id: 'i1',
              name: 'Independent 1',
              steps: 3,
              hasAv: false,
              supportOnly: true,
              static: false,
              supportType: null,
            },
          ],
        },
      ],
    }

    expect(parseFormationRoster(content)).toEqual(content)
  })

  it('defaults missing unit and independent flags to false', () => {
    const parsed = parseFormationRoster(singleFormationRoster({}))

    expect(parsed?.sides[0]?.formations[0]?.units[0]).toEqual({
      id: 'u1',
      name: 'Unit 1',
      steps: 4,
      hasAv: false,
      supportOnly: false,
      static: false,
      supportType: null,
    })
    expect(parsed?.sides[0]?.independents[0]).toEqual({
      id: 'i1',
      name: 'Independent 1',
      steps: 3,
      hasAv: false,
      supportOnly: false,
      static: false,
      supportType: null,
    })
  })

  it('parses all Support types on AV units and independents and normalizes non-AV Support type to null', () => {
    const content = {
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
              color: '#234dab',
              intrinsicArtillery: 0,
              units: [
                {
                  id: 'u-red',
                  name: 'Red Unit',
                  steps: 2,
                  hasAv: true,
                  supportOnly: false,
                  static: false,
                  supportType: 'red',
                },
                {
                  id: 'u-limited',
                  name: 'Limited Unit',
                  steps: 2,
                  hasAv: true,
                  supportOnly: false,
                  static: false,
                  supportType: 'limited',
                },
                {
                  id: 'u-stand-off',
                  name: 'Stand-Off Unit',
                  steps: 2,
                  hasAv: true,
                  supportOnly: false,
                  static: false,
                  supportType: 'standOff',
                },
                {
                  id: 'u-non-av-missing',
                  name: 'Non-AV Unit Missing',
                  steps: 2,
                  hasAv: false,
                  supportOnly: false,
                  static: false,
                },
                {
                  id: 'u-non-av-null',
                  name: 'Non-AV Unit Null',
                  steps: 2,
                  hasAv: false,
                  supportOnly: false,
                  static: false,
                  supportType: null,
                },
              ],
            },
          ],
          independents: [
            {
              id: 'i-stand-off',
              name: 'Stand-Off Independent',
              steps: 1,
              hasAv: true,
              supportOnly: false,
              static: false,
              supportType: 'standOff',
            },
            {
              id: 'i-non-av',
              name: 'Non-AV Independent',
              steps: 1,
              hasAv: false,
              supportOnly: false,
              static: false,
            },
          ],
        },
      ],
    }

    const parsed = parseFormationRoster(content)

    expect(
      parsed?.sides[0]?.formations[0]?.units.map((unit) => [unit.id, unit.supportType]),
    ).toEqual([
      ['u-red', 'red'],
      ['u-limited', 'limited'],
      ['u-stand-off', 'standOff'],
      ['u-non-av-missing', null],
      ['u-non-av-null', null],
    ])
    expect(
      parsed?.sides[0]?.independents.map((independent) => [
        independent.id,
        independent.supportType,
      ]),
    ).toEqual([
      ['i-stand-off', 'standOff'],
      ['i-non-av', null],
    ])
  })

  const invalidSupportTypeCases: Array<
    [
      string,
      Record<string, unknown>,
      Record<string, unknown>,
      Record<string, unknown>?,
    ]
  > = [
    ['missing Support type on an AV unit', {}, { hasAv: true }],
    ['null Support type on an AV unit', {}, { hasAv: true, supportType: null }],
    ['unknown Support type on an AV unit', {}, { hasAv: true, supportType: 'heavy' }],
    ['non-string Support type on an AV unit', {}, { hasAv: true, supportType: 2 }],
    ['non-null Support type on a non-AV unit', {}, { supportType: 'red' }],
    ['missing Support type on an AV independent', {}, {}, { hasAv: true }],
    ['null Support type on an AV independent', {}, {}, { hasAv: true, supportType: null }],
    ['unknown Support type on an AV independent', {}, {}, { hasAv: true, supportType: 'none' }],
    ['non-null Support type on a non-AV independent', {}, {}, { supportType: 'limited' }],
  ]

  it.each(invalidSupportTypeCases)(
    'rejects %s',
    (_label, formationOverrides, unitOverrides, independentOverrides = {}) => {
      expect(
        parseFormationRoster(
          singleFormationRoster(formationOverrides, unitOverrides, independentOverrides),
        ),
      ).toBeNull()
    },
  )

  it('snapshots Support types faithfully for units and independents', () => {
    const roster = makeFormationRoster()

    const snapshot = snapshotFormationRoster(roster)

    expect(snapshot).toEqual(roster)
    expect(snapshot).not.toBe(roster)
    expect(snapshot.sides[0]?.formations[0]?.units[1]?.supportType).toBe('red')
    expect(snapshot.sides[0]?.formations[0]?.units[0]?.supportType).toBeNull()
    expect(snapshot.sides[0]?.independents[0]?.supportType).toBe('red')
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
                color: '#234dab',
                intrinsicArtillery: 0,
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
            formations: [
              { id: 'f1', name: 'Formation 1', color: '#234dab', intrinsicArtillery: 0, units: [] },
            ],
            independents: [],
          },
          {
            id: 'germans',
            name: 'Germans',
            formations: [
              { id: 'f1', name: 'Formation 2', color: '#234dab', intrinsicArtillery: 0, units: [] },
            ],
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
                color: '#234dab',
                intrinsicArtillery: 0,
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

  it.each([
    ['named colour', { color: 'blue' }],
    ['short hex colour', { color: '#234' }],
    ['hex colour with invalid digits', { color: '#234daz' }],
    ['empty colour', { color: '' }],
    ['non-string colour', { color: 123 }],
    ['missing colour', { color: undefined }],
  ])('rejects invalid formation colour: %s', (_label, overrides) => {
    expect(parseFormationRoster(singleFormationRoster(overrides))).toBeNull()
  })

  it.each([
    ['negative intrinsic artillery', { intrinsicArtillery: -1 }],
    ['fractional intrinsic artillery', { intrinsicArtillery: 1.5 }],
    ['string intrinsic artillery', { intrinsicArtillery: '2' }],
    ['null intrinsic artillery', { intrinsicArtillery: null }],
    ['missing intrinsic artillery', { intrinsicArtillery: undefined }],
  ])('rejects invalid intrinsic artillery: %s', (_label, overrides) => {
    expect(parseFormationRoster(singleFormationRoster(overrides))).toBeNull()
  })

  it.each(['hasAv', 'supportOnly', 'static'])(
    'rejects non-boolean unit flag %s',
    (flag) => {
      expect(parseFormationRoster(singleFormationRoster({}, { [flag]: 'true' }))).toBeNull()
    },
  )

  it.each(['hasAv', 'supportOnly', 'static'])(
    'rejects non-boolean independent flag %s',
    (flag) => {
      expect(parseFormationRoster(singleFormationRoster({}, {}, { [flag]: 1 }))).toBeNull()
    },
  )
})

describe('formation name sorting', () => {
  it('sorts naturally and case-insensitively without mutating the input order', () => {
    const items = [
      { name: '10 Pz Div' },
      { name: 'alpha' },
      { name: '2 Pz Div' },
      { name: 'Beta' },
    ]

    const sorted = sortByFormationName(items, (item) => item.name)

    expect(sorted.map((item) => item.name)).toEqual([
      '2 Pz Div',
      '10 Pz Div',
      'alpha',
      'Beta',
    ])
    expect(items.map((item) => item.name)).toEqual([
      '10 Pz Div',
      'alpha',
      '2 Pz Div',
      'Beta',
    ])
  })
})
