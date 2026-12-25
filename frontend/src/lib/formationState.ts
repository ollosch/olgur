import { findRosterFormation } from '@/lib/formationRoster'
import {
  FORMATION_STATE_VERSION,
  type FormationRoster,
  type FormationRosterFormation,
  type FormationSideState,
  type FormationState,
  type FormationStateDocument,
  type FormationStepTotals,
} from '@/types/formation'

/**
 * Pure Formation Manager state transitions. State documents are immutable
 * values: every transition returns a new document and leaves the input intact.
 */
export function createEmptyFormationState(roster: FormationRoster): FormationStateDocument {
  return {
    version: FORMATION_STATE_VERSION,
    sides: roster.sides.map((side) => ({
      id: side.id,
      unassignedArtilleryPoints: 0,
      formations: [],
      independents: side.independents.map((unit) => ({
        unitId: unit.id,
        status: 'waiting',
        steps: unit.steps,
        assignedFormationId: null,
      })),
    })),
  }
}

function createInitialFormationState(rosterFormation: FormationRosterFormation): FormationState {
  return {
    formationId: rosterFormation.id,
    fatigue: 0,
    preparedDefense: false,
    msrBlockedLevel: 0,
    done: false,
    artilleryPoints: 0,
    supportUnitIds: [],
    units: rosterFormation.units.map((unit) => ({
      unitId: unit.id,
      status: 'in_play',
      steps: unit.steps,
    })),
  }
}

export function findFormationState(
  state: FormationStateDocument,
  formationId: string,
): { side: FormationSideState; formation: FormationState } | null {
  for (const side of state.sides) {
    const formation = side.formations.find((entry) => entry.formationId === formationId)
    if (formation) return { side, formation }
  }
  return null
}

export function addFormationToState(
  state: FormationStateDocument,
  roster: FormationRoster,
  formationId: string,
): FormationStateDocument {
  const rosterFormation = findRosterFormation(roster, formationId)
  if (!rosterFormation || findFormationState(state, formationId)) return state

  const sideId = rosterFormation.side.id
  const sideIndex = state.sides.findIndex((side) => side.id === sideId)
  if (sideIndex === -1) return state

  const sides = state.sides.map((side, index) =>
    index === sideIndex
      ? { ...side, formations: [...side.formations, createInitialFormationState(rosterFormation.formation)] }
      : side,
  )
  return { version: state.version, sides }
}

export function removeFormationFromState(
  state: FormationStateDocument,
  formationId: string,
): FormationStateDocument {
  const found = findFormationState(state, formationId)
  if (!found) return state

  const removedUnitIds = new Set(found.formation.units.map((unit) => unit.unitId))
  const sides = state.sides.map((side) => {
    if (side.id !== found.side.id) return side
    return {
      ...side,
      unassignedArtilleryPoints:
        side.unassignedArtilleryPoints + found.formation.artilleryPoints,
      formations: side.formations
        .filter((formation) => formation.formationId !== formationId)
        .map((formation) => ({
          ...formation,
          supportUnitIds: formation.supportUnitIds.filter((unitId) => !removedUnitIds.has(unitId)),
        })),
      independents: side.independents.map((independent) =>
        independent.assignedFormationId === formationId
          ? { ...independent, assignedFormationId: null }
          : independent,
      ),
    }
  })
  return { version: state.version, sides }
}

/** Active (in-play) unit step totals for one formation, ordered by roster data. */
export function formationStepTotals(
  formation: FormationState,
  rosterFormation: FormationRosterFormation,
): FormationStepTotals {
  let steps = 0
  let startingSteps = 0

  for (const unit of formation.units) {
    if (unit.status !== 'in_play') continue
    const rosterUnit = rosterFormation.units.find((entry) => entry.id === unit.unitId)
    steps += unit.steps
    startingSteps += rosterUnit?.steps ?? unit.steps
  }

  return { steps, startingSteps }
}
