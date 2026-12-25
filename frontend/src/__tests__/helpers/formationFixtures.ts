import type { GameDatum } from '@/types/domain'
import type { FormationRoster } from '@/types/formation'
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
            units: [
              { id: '10-arm-inf-bn', name: '10 Arm Inf Bn', steps: 4 },
              { id: '37-arm-bn', name: '37 Arm Bn', steps: 3 },
            ],
          },
          {
            id: '35-inf-div',
            name: '35 Inf Div',
            units: [{ id: '1-137-inf-bn', name: '1/137 Inf Bn', steps: 6 }],
          },
        ],
        independents: [{ id: '602-td-bn', name: '602 TD Bn', steps: 3 }],
      },
      {
        id: 'germans',
        name: 'Germans',
        formations: [
          {
            id: '11-pz-div',
            name: '11 Pz Div',
            units: [
              { id: 'i-15-pz-bn', name: 'I/15 Pz Bn', steps: 2 },
              { id: 'ii-110-inf-bn', name: 'II/110 Inf Bn', steps: 4 },
            ],
          },
        ],
        independents: [{ id: '959-sec-static-bn', name: '959 Sec Static Bn', steps: 3 }],
      },
    ],
  }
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
