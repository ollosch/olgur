import type { GameDatum } from '@/types/domain'
import type { FormationRoster } from '@/tools/formation-manager/types'
import { makeGameDatum } from './fakeContentSource'

export function makeFormationRoster(): FormationRoster {
  return {
    id: 'arracourt',
    name: 'Arracourt',
    sides: [
      {
        id: 'allies',
        name: 'Allies',
        formations: [
          {
            id: 'cca-4-arm-bde',
            name: 'CCA/4 Arm Bde',
            color: '#234dab',
            intrinsicArtillery: 2,
            units: [
              {
                id: '10-arm-inf-bn',
                name: '10 Arm Inf Bn',
                steps: 4,
                hasAv: false,
                supportOnly: false,
                static: false,
                supportType: null,
              },
              {
                id: '37-arm-bn',
                name: '37 Arm Bn',
                steps: 3,
                hasAv: true,
                supportOnly: false,
                static: false,
                supportType: 'red',
              },
            ],
          },
          {
            id: '35-inf-div',
            name: '35 Inf Div',
            color: '#f13330',
            intrinsicArtillery: 2,
            units: [
              {
                id: '1-137-inf-bn',
                name: '1/137 Inf Bn',
                steps: 6,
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
            id: '602-td-bn',
            name: '602 TD Bn',
            steps: 3,
            hasAv: true,
            supportOnly: false,
            static: false,
            supportType: 'red',
          },
        ],
      },
      {
        id: 'germans',
        name: 'Germans',
        formations: [
          {
            id: '11-pz-div',
            name: '11 Pz Div',
            color: '#1844a1',
            intrinsicArtillery: 2,
            units: [
              {
                id: 'i-15-pz-bn',
                name: 'I/15 Pz Bn',
                steps: 2,
                hasAv: true,
                supportOnly: false,
                static: false,
                supportType: 'limited',
              },
              {
                id: 'ii-110-inf-bn',
                name: 'II/110 Inf Bn',
                steps: 4,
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
            id: '959-sec-static-bn',
            name: '959 Sec Static Bn',
            steps: 3,
            hasAv: false,
            supportOnly: false,
            static: true,
            supportType: null,
          },
        ],
      },
    ],
  }
}

export function makeFormationRosterWithSupportRules(): FormationRoster {
  const roster = makeFormationRoster()
  roster.sides[0]!.formations[0]!.units.push({
    id: 'cca-support-only',
    name: 'CCA Support Only',
    steps: 2,
    hasAv: true,
    supportOnly: true,
    static: false,
    supportType: 'red',
  })
  roster.sides[0]!.independents.push(
    {
      id: 'support-only-ind',
      name: 'Support Only Independent',
      steps: 2,
      hasAv: true,
      supportOnly: true,
      static: false,
      supportType: 'limited',
    },
    {
      id: 'non-av-ind',
      name: 'Non-AV Independent',
      steps: 1,
      hasAv: false,
      supportOnly: false,
      static: false,
      supportType: null,
    },
  )
  roster.sides[1]!.independents[0]!.hasAv = true
  roster.sides[1]!.independents[0]!.supportType = 'red'
  return roster
}

export function makeFormationDatum(
  id = 'formation-arracourt',
  overrides: Partial<GameDatum> = {},
): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'formation',
    slug: 'formation-arracourt',
    name: 'Arracourt',
    content: makeFormationRoster() as unknown as Record<string, unknown>,
    ...overrides,
  })
}
