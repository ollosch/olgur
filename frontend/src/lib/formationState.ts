import {
  findRosterFormation,
  parseFormationRoster,
  snapshotFormationRoster,
} from '@/lib/formationRoster'
import {
  FORMATION_STATE_VERSION,
  type FormationDeadPoolEntry,
  type FormationFatigue,
  type FormationFolderSummary,
  type FormationIndependentState,
  type FormationMsrBlockedLevel,
  type FormationRoster,
  type FormationRosterFormation,
  type FormationRosterIndependent,
  type FormationRosterSide,
  type FormationSideState,
  type FormationState,
  type FormationStateDocument,
  type FormationStepSegments,
  type FormationStepTotals,
  type FormationUnitState,
  type FormationUnitStatus,
} from '@/types/formation'

/**
 * Pure Formation Manager state transitions. State documents are immutable
 * values: every transition returns a new document and leaves the input intact.
 */
export function createEmptyFormationState(roster: FormationRoster): FormationStateDocument {
  return {
    version: FORMATION_STATE_VERSION,
    roster: snapshotFormationRoster(roster),
    sides: roster.sides.map((side) => ({
      id: side.id,
      unassignedArtilleryPoints: 0,
      folders: [],
      formations: [],
      independents: side.independents.map((unit) => defaultIndependentState(unit)),
    })),
  }
}

function defaultIndependentState(
  unit: FormationRosterIndependent,
  status: FormationIndependentState['status'] = 'waiting',
): FormationIndependentState {
  return {
    unitId: unit.id,
    status,
    steps: unit.steps,
    assignedFormationId: null,
  }
}

// Support-only units auto-enter Support only when they are AV, matching the
// AV-only Support eligibility rule.
function isAutoSupportUnit(unit: { hasAv: boolean; supportOnly: boolean }): boolean {
  return unit.supportOnly && unit.hasAv
}

function createInitialFormationState(rosterFormation: FormationRosterFormation): FormationState {
  return {
    formationId: rosterFormation.id,
    folder: null,
    fatigue: 0,
    preparedDefense: false,
    msrBlockedLevel: 0,
    done: false,
    assignedArtilleryPoints: 0,
    supportUnitIds: rosterFormation.units
      .filter(isAutoSupportUnit)
      .map((unit) => unit.id),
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
  return { ...state, sides }
}

export function removeFormationFromState(
  state: FormationStateDocument,
  formationId: string,
): FormationStateDocument {
  const found = findFormationState(state, formationId)
  if (!found) return state

  const removedUnitIds = new Set([
    ...found.formation.units.map((unit) => unit.unitId),
    ...found.side.independents
      .filter((independent) => independent.assignedFormationId === formationId)
      .map((independent) => independent.unitId),
  ])
  const sides = state.sides.map((side) => {
    if (side.id !== found.side.id) return side
    return {
      ...side,
      unassignedArtilleryPoints:
        side.unassignedArtilleryPoints + found.formation.assignedArtilleryPoints,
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
  return { ...state, sides }
}

function updateFormationState(
  state: FormationStateDocument,
  formationId: string,
  update: (formation: FormationState) => FormationState,
): FormationStateDocument {
  for (let sideIndex = 0; sideIndex < state.sides.length; sideIndex++) {
    const side = state.sides[sideIndex]
    if (!side) continue
    const formationIndex = side.formations.findIndex(
      (formation) => formation.formationId === formationId,
    )
    if (formationIndex === -1) continue
    const formation = side.formations[formationIndex]
    if (!formation) continue
    const nextFormation = update(formation)
    if (nextFormation === formation) return state
    const formations = [...side.formations]
    formations[formationIndex] = nextFormation
    const sides = [...state.sides]
    sides[sideIndex] = { ...side, formations }
    return { ...state, sides }
  }
  return state
}

export function setFormationFatigue(
  state: FormationStateDocument,
  formationId: string,
  fatigue: FormationFatigue,
): FormationStateDocument {
  return updateFormationState(state, formationId, (formation) =>
    formation.fatigue === fatigue ? formation : { ...formation, fatigue },
  )
}

export function setFormationPreparedDefense(
  state: FormationStateDocument,
  formationId: string,
  preparedDefense: boolean,
): FormationStateDocument {
  return updateFormationState(state, formationId, (formation) =>
    formation.preparedDefense === preparedDefense ? formation : { ...formation, preparedDefense },
  )
}

export function setFormationMsrBlockedLevel(
  state: FormationStateDocument,
  formationId: string,
  msrBlockedLevel: FormationMsrBlockedLevel,
): FormationStateDocument {
  return updateFormationState(state, formationId, (formation) =>
    formation.msrBlockedLevel === msrBlockedLevel
      ? formation
      : { ...formation, msrBlockedLevel },
  )
}

export function setFormationDone(
  state: FormationStateDocument,
  formationId: string,
  done: boolean,
): FormationStateDocument {
  return updateFormationState(state, formationId, (formation) =>
    formation.done === done ? formation : { ...formation, done },
  )
}

function normalizeNonNegativeInteger(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(Math.trunc(value), 0)
}

/** Set one side's unassigned artillery pool to a non-negative integer. */
export function setSideUnassignedArtilleryPoints(
  state: FormationStateDocument,
  sideId: string,
  points: number,
): FormationStateDocument {
  const side = state.sides.find((entry) => entry.id === sideId)
  if (!side) return state
  const normalized = normalizeNonNegativeInteger(points)
  if (side.unassignedArtilleryPoints === normalized) return state
  return replaceSideState(state, sideId, { ...side, unassignedArtilleryPoints: normalized })
}

/** Adjust one side's unassigned artillery pool by a delta, clamped at zero. */
export function adjustSideUnassignedArtilleryPoints(
  state: FormationStateDocument,
  sideId: string,
  delta: number,
): FormationStateDocument {
  if (!Number.isFinite(delta)) return state
  const side = state.sides.find((entry) => entry.id === sideId)
  if (!side) return state
  return setSideUnassignedArtilleryPoints(state, sideId, side.unassignedArtilleryPoints + delta)
}

/**
 * Move one assigned generic artillery point from the side pool to an in-play
 * formation on that side. Preserves the generic side total. There is no
 * per-formation cap.
 */
export function assignArtilleryPointToFormation(
  state: FormationStateDocument,
  formationId: string,
): FormationStateDocument {
  const found = findFormationState(state, formationId)
  if (!found) return state
  if (found.side.unassignedArtilleryPoints <= 0) return state
  return replaceSideState(state, found.side.id, {
    ...found.side,
    unassignedArtilleryPoints: found.side.unassignedArtilleryPoints - 1,
    formations: found.side.formations.map((formation) =>
      formation.formationId === formationId
        ? { ...formation, assignedArtilleryPoints: formation.assignedArtilleryPoints + 1 }
        : formation,
    ),
  })
}

/** Move one assigned generic artillery point from a formation back to its side pool. */
export function unassignArtilleryPointFromFormation(
  state: FormationStateDocument,
  formationId: string,
): FormationStateDocument {
  const found = findFormationState(state, formationId)
  if (!found || found.formation.assignedArtilleryPoints <= 0) return state
  return replaceSideState(state, found.side.id, {
    ...found.side,
    unassignedArtilleryPoints: found.side.unassignedArtilleryPoints + 1,
    formations: found.side.formations.map((formation) =>
      formation.formationId === formationId
        ? { ...formation, assignedArtilleryPoints: formation.assignedArtilleryPoints - 1 }
        : formation,
    ),
  })
}

/**
 * Move one assigned generic artillery point directly between two in-play
 * formations on the same side. The source must have an assigned point; there is
 * no destination cap. The side pool is unused.
 */
export function moveArtilleryPointBetweenFormations(
  state: FormationStateDocument,
  fromFormationId: string,
  toFormationId: string,
): FormationStateDocument {
  if (fromFormationId === toFormationId) return state
  const source = findFormationState(state, fromFormationId)
  if (!source || source.formation.assignedArtilleryPoints <= 0) return state
  const destination = findFormationState(state, toFormationId)
  if (!destination || destination.side.id !== source.side.id) return state

  return replaceSideState(state, source.side.id, {
    ...source.side,
    formations: source.side.formations.map((formation) => {
      if (formation.formationId === fromFormationId) {
        return {
          ...formation,
          assignedArtilleryPoints: formation.assignedArtilleryPoints - 1,
        }
      }
      if (formation.formationId === toFormationId) {
        return {
          ...formation,
          assignedArtilleryPoints: formation.assignedArtilleryPoints + 1,
        }
      }
      return formation
    }),
  })
}

/**
 * A formation's usable artillery is its fixed roster intrinsic artillery plus
 * its editable assigned generic points.
 */
export function formationUsableArtilleryPoints(
  formation: FormationState,
  rosterFormation: FormationRosterFormation,
): number {
  return rosterFormation.intrinsicArtillery + formation.assignedArtilleryPoints
}

export function clearDone(state: FormationStateDocument): FormationStateDocument {
  let changed = false
  const sides = state.sides.map((side) => {
    let sideChanged = false
    const formations = side.formations.map((formation) => {
      if (!formation.done) return formation
      sideChanged = true
      changed = true
      return { ...formation, done: false }
    })
    return sideChanged ? { ...side, formations } : side
  })
  return changed ? { ...state, sides } : state
}

function clampUnitSteps(value: number, maxSteps: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(Math.max(Math.trunc(value), 0), Math.max(maxSteps, 0))
}

/**
 * Set one intrinsic unit's current steps, clamped from 0 through that unit's
 * roster step value. Unknown formations, units, or roster units are no-ops.
 */
export function setFormationUnitSteps(
  state: FormationStateDocument,
  formationId: string,
  unitId: string,
  steps: number,
  rosterFormation: FormationRosterFormation,
): FormationStateDocument {
  const rosterUnit = rosterFormation.units.find((unit) => unit.id === unitId)
  if (!rosterUnit) return state
  const clamped = clampUnitSteps(steps, rosterUnit.steps)
  return updateFormationState(state, formationId, (formation) => {
    const unitIndex = formation.units.findIndex((unit) => unit.unitId === unitId)
    if (unitIndex === -1) return formation
    const unit = formation.units[unitIndex]
    if (!unit || unit.steps === clamped) return formation
    const units = [...formation.units]
    units[unitIndex] = { ...unit, steps: clamped }
    return { ...formation, units }
  })
}

/** Adjust one intrinsic unit's current steps by a delta, clamped to its roster bounds. */
export function adjustFormationUnitSteps(
  state: FormationStateDocument,
  formationId: string,
  unitId: string,
  delta: number,
  rosterFormation: FormationRosterFormation,
): FormationStateDocument {
  if (!Number.isFinite(delta)) return state
  const rosterUnit = rosterFormation.units.find((unit) => unit.id === unitId)
  if (!rosterUnit) return state
  const found = findFormationState(state, formationId)
  const unit = found?.formation.units.find((entry) => entry.unitId === unitId)
  if (!unit) return state
  return setFormationUnitSteps(state, formationId, unitId, unit.steps + delta, rosterFormation)
}

function findIndependentState(
  state: FormationStateDocument,
  sideId: string,
  unitId: string,
): { side: FormationSideState; independent: FormationIndependentState } | null {
  const side = state.sides.find((entry) => entry.id === sideId)
  const independent = side?.independents.find((entry) => entry.unitId === unitId)
  return side && independent ? { side, independent } : null
}

function replaceSideState(
  state: FormationStateDocument,
  sideId: string,
  nextSide: FormationSideState,
): FormationStateDocument {
  return {
    ...state,
    sides: state.sides.map((side) => (side.id === sideId ? nextSide : side)),
  }
}

function rosterUnitById(
  rosterFormation: FormationRosterFormation | undefined,
  unitId: string,
): FormationRosterFormation['units'][number] | undefined {
  return rosterFormation?.units.find((unit) => unit.id === unitId)
}

function rosterIndependentById(
  rosterSide: FormationRosterSide,
  unitId: string,
): FormationRosterIndependent | undefined {
  return rosterSide.independents.find((unit) => unit.id === unitId)
}

function lockedSupportUnitIds(
  side: FormationSideState,
  formation: FormationState,
  rosterSide: FormationRosterSide,
): string[] {
  const rosterFormation = rosterSide.formations.find(
    (entry) => entry.id === formation.formationId,
  )
  return supportCandidateUnitIds(side, formation, rosterSide).filter((unitId) => {
    const intrinsic = rosterUnitById(rosterFormation, unitId)
    if (intrinsic) return intrinsic.supportOnly
    return rosterIndependentById(rosterSide, unitId)?.supportOnly === true
  })
}

function clearSideSupportForUnit(side: FormationSideState, unitId: string): FormationSideState {
  let changed = false
  const formations = side.formations.map((formation) => {
    if (!formation.supportUnitIds.includes(unitId)) return formation
    changed = true
    return {
      ...formation,
      supportUnitIds: formation.supportUnitIds.filter((entry) => entry !== unitId),
    }
  })
  return changed ? { ...side, formations } : side
}

/**
 * Move one side's independent unit between waiting and in play without
 * resetting its steps. Waiting independent units are always unassigned and
 * cannot remain in Support, so they clear both on the way to waiting.
 */
export function setIndependentUnitStatus(
  state: FormationStateDocument,
  sideId: string,
  unitId: string,
  status: FormationUnitStatus,
): FormationStateDocument {
  const found = findIndependentState(state, sideId, unitId)
  if (!found) return state
  const { side, independent } = found

  if (status === 'in_play') {
    if (independent.status === 'in_play') return state
    const sideWithoutSupport = clearSideSupportForUnit(side, unitId)
    return replaceSideState(state, sideId, {
      ...sideWithoutSupport,
      independents: side.independents.map((entry) =>
        entry.unitId === unitId
          ? { ...entry, status: 'in_play', assignedFormationId: null }
          : entry,
      ),
    })
  }

  const needsNormalization = independent.assignedFormationId !== null
  const sideWithoutSupport = clearSideSupportForUnit(side, unitId)
  if (independent.status === 'waiting' && !needsNormalization && sideWithoutSupport === side) {
    return state
  }
  return replaceSideState(state, sideId, {
    ...sideWithoutSupport,
    independents: side.independents.map((entry) =>
      entry.unitId === unitId
        ? { ...entry, status: 'waiting', assignedFormationId: null }
        : entry,
    ),
  })
}

/** Set one side independent unit's steps, clamped from 0 through its roster steps. */
export function setIndependentUnitSteps(
  state: FormationStateDocument,
  sideId: string,
  unitId: string,
  steps: number,
  rosterIndependent: FormationRosterIndependent,
): FormationStateDocument {
  if (rosterIndependent.id !== unitId) return state
  const found = findIndependentState(state, sideId, unitId)
  if (!found) return state
  const clamped = clampUnitSteps(steps, rosterIndependent.steps)
  if (found.independent.steps === clamped) return state
  const { side } = found
  return replaceSideState(state, sideId, {
    ...side,
    independents: side.independents.map((entry) =>
      entry.unitId === unitId ? { ...entry, steps: clamped } : entry,
    ),
  })
}

/** Adjust one side independent unit's steps by a delta, clamped to its roster bounds. */
export function adjustIndependentUnitSteps(
  state: FormationStateDocument,
  sideId: string,
  unitId: string,
  delta: number,
  rosterIndependent: FormationRosterIndependent,
): FormationStateDocument {
  if (!Number.isFinite(delta) || rosterIndependent.id !== unitId) return state
  const found = findIndependentState(state, sideId, unitId)
  if (!found) return state
  return setIndependentUnitSteps(
    state,
    sideId,
    unitId,
    found.independent.steps + delta,
    rosterIndependent,
  )
}

/**
 * Assign an in-play independent unit to one in-play formation on its own side.
 * Reassigning moves it directly and clears any Support reference to it on that
 * side. Waiting or unknown units and unknown or other-side formation targets
 * are no-ops.
 */
export function assignIndependentUnitToFormation(
  state: FormationStateDocument,
  sideId: string,
  unitId: string,
  formationId: string,
  rosterIndependent: FormationRosterIndependent,
): FormationStateDocument {
  const found = findIndependentState(state, sideId, unitId)
  if (!found || found.independent.status !== 'in_play') return state
  if (rosterIndependent.id !== unitId || rosterIndependent.static) return state
  if (!found.side.formations.some((formation) => formation.formationId === formationId)) {
    return state
  }
  const autoSupport = isAutoSupportUnit(rosterIndependent)
  if (found.independent.assignedFormationId === formationId) {
    if (!autoSupport) return state
    const target = found.side.formations.find(
      (formation) => formation.formationId === formationId,
    )
    const elsewhere = found.side.formations.some(
      (formation) =>
        formation.formationId !== formationId && formation.supportUnitIds.includes(unitId),
    )
    if (target?.supportUnitIds.includes(unitId) && !elsewhere) return state
  }
  const sideWithoutSupport = clearSideSupportForUnit(found.side, unitId)
  const formations = sideWithoutSupport.formations.map((formation) => {
    if (autoSupport && formation.formationId === formationId) {
      return { ...formation, supportUnitIds: [...formation.supportUnitIds, unitId] }
    }
    return formation
  })
  return replaceSideState(state, sideId, {
    ...sideWithoutSupport,
    formations,
    independents: sideWithoutSupport.independents.map((entry) =>
      entry.unitId === unitId ? { ...entry, assignedFormationId: formationId } : entry,
    ),
  })
}

/**
 * Unassign an independent unit and clear any Support reference to it on its
 * side. An in-play Support-only independent cannot be explicitly unassigned;
 * moving it to waiting clears its assignment and Support instead.
 */
export function unassignIndependentUnit(
  state: FormationStateDocument,
  sideId: string,
  unitId: string,
  rosterIndependent: FormationRosterIndependent,
): FormationStateDocument {
  if (rosterIndependent.id !== unitId) return state
  const found = findIndependentState(state, sideId, unitId)
  if (!found) return state
  if (found.independent.status === 'in_play' && rosterIndependent.supportOnly) return state
  const sideWithoutSupport = clearSideSupportForUnit(found.side, unitId)
  if (found.independent.assignedFormationId === null && sideWithoutSupport === found.side) {
    return state
  }
  return replaceSideState(state, sideId, {
    ...sideWithoutSupport,
    independents: found.side.independents.map((entry) =>
      entry.unitId === unitId ? { ...entry, assignedFormationId: null } : entry,
    ),
  })
}

/**
 * Move one intrinsic unit between waiting and in play without resetting its
 * steps. Sending a unit to waiting clears any Support reference to it on the
 * same side. Moving an in-play AV Support-only unit into play automatically
 * adds it to its formation's Support.
 */
export function setFormationUnitStatus(
  state: FormationStateDocument,
  formationId: string,
  unitId: string,
  status: FormationUnitStatus,
  rosterFormation: FormationRosterFormation,
): FormationStateDocument {
  const found = findFormationState(state, formationId)
  const unit = found?.formation.units.find((entry) => entry.unitId === unitId)
  if (!found || !unit || unit.status === status) return state

  const rosterUnit = rosterUnitById(rosterFormation, unitId)
  const autoSupport = status === 'in_play' && rosterUnit !== undefined && isAutoSupportUnit(rosterUnit)
  const sides = state.sides.map((side) => {
    if (side.id !== found.side.id) return side
    const formations = side.formations.map((formation) => {
      let nextFormation = formation
      if (formation.formationId === formationId) {
        nextFormation = {
          ...nextFormation,
          units: formation.units.map((entry) =>
            entry.unitId === unitId ? { ...entry, status } : entry,
          ),
        }
      }
      if (status === 'waiting' || (autoSupport && formation.formationId !== formationId)) {
        if (nextFormation.supportUnitIds.includes(unitId)) {
          nextFormation = {
            ...nextFormation,
            supportUnitIds: nextFormation.supportUnitIds.filter((entry) => entry !== unitId),
          }
        }
      }
      if (
        autoSupport &&
        formation.formationId === formationId &&
        !nextFormation.supportUnitIds.includes(unitId)
      ) {
        nextFormation = {
          ...nextFormation,
          supportUnitIds: [...nextFormation.supportUnitIds, unitId],
        }
      }
      return nextFormation
    })
    return { ...side, formations }
  })
  return { ...state, sides }
}

/**
 * Unit ids eligible to be Support for a formation: its in-play AV intrinsic
 * units plus same-side in-play AV independent units assigned to it. Static
 * independent units are never eligible.
 */
export function supportCandidateUnitIds(
  side: FormationSideState,
  formation: FormationState,
  rosterSide: FormationRosterSide,
): string[] {
  if (!side.formations.some((entry) => entry.formationId === formation.formationId)) return []
  const rosterFormation = rosterSide.formations.find(
    (entry) => entry.id === formation.formationId,
  )
  if (!rosterFormation) return []
  const candidates: string[] = []
  for (const unit of formation.units) {
    if (unit.status !== 'in_play') continue
    if (rosterUnitById(rosterFormation, unit.unitId)?.hasAv !== true) continue
    if (!candidates.includes(unit.unitId)) candidates.push(unit.unitId)
  }
  for (const independent of side.independents) {
    if (
      independent.status !== 'in_play' ||
      independent.assignedFormationId !== formation.formationId ||
      candidates.includes(independent.unitId)
    ) {
      continue
    }
    const rosterIndependent = rosterIndependentById(rosterSide, independent.unitId)
    if (!rosterIndependent?.hasAv || rosterIndependent.static) continue
    candidates.push(independent.unitId)
  }
  return candidates
}

/** Support unit ids already owned by a formation on one side, optionally excluding one formation. */
export function supportUnitIdsInUse(
  state: FormationStateDocument,
  sideId: string,
  excludeFormationId?: string,
): string[] {
  const side = state.sides.find((entry) => entry.id === sideId)
  if (!side) return []
  const used: string[] = []
  for (const formation of side.formations) {
    if (formation.formationId === excludeFormationId) continue
    for (const unitId of formation.supportUnitIds) {
      if (!used.includes(unitId)) used.push(unitId)
    }
  }
  return used
}

/**
 * Replace a formation's Support list. Entries must be eligible for that
 * formation and not already Support for another formation on the same side;
 * duplicates and invalid entries are dropped. In-play Support-only units are
 * always retained in Support.
 */
export function setFormationSupportUnitIds(
  state: FormationStateDocument,
  formationId: string,
  unitIds: string[],
  rosterSide: FormationRosterSide,
): FormationStateDocument {
  const found = findFormationState(state, formationId)
  if (!found) return state
  const { side, formation } = found
  const allowed = new Set(supportCandidateUnitIds(side, formation, rosterSide))
  const locked = lockedSupportUnitIds(side, formation, rosterSide)
  const lockedSet = new Set(locked)
  const usedElsewhere = new Set(
    supportUnitIdsInUse(state, side.id, formationId).filter((unitId) => !lockedSet.has(unitId)),
  )
  const next: string[] = []
  for (const unitId of unitIds) {
    if (!allowed.has(unitId) || usedElsewhere.has(unitId) || next.includes(unitId)) continue
    next.push(unitId)
  }
  for (const unitId of locked) {
    if (!next.includes(unitId)) next.push(unitId)
  }
  const sameFormationSupport =
    next.length === formation.supportUnitIds.length &&
    next.every((unitId, index) => unitId === formation.supportUnitIds[index])
  const otherFormationsContainLocked = locked.some((lockedId) =>
    side.formations.some(
      (entry) =>
        entry.formationId !== formationId && entry.supportUnitIds.includes(lockedId),
    ),
  )
  if (sameFormationSupport && !otherFormationsContainLocked) return state
  const formations = side.formations.map((entry) => {
    if (entry.formationId === formationId) {
      return sameFormationSupport ? entry : { ...entry, supportUnitIds: next }
    }
    if (
      otherFormationsContainLocked &&
      entry.supportUnitIds.some((unitId) => lockedSet.has(unitId))
    ) {
      return {
        ...entry,
        supportUnitIds: entry.supportUnitIds.filter((unitId) => !lockedSet.has(unitId)),
      }
    }
    return entry
  })
  return replaceSideState(state, side.id, { ...side, formations })
}

/** Toggle one eligible, unowned unit in a formation's Support list. */
export function toggleFormationSupportUnit(
  state: FormationStateDocument,
  formationId: string,
  unitId: string,
  rosterSide: FormationRosterSide,
): FormationStateDocument {
  const found = findFormationState(state, formationId)
  if (!found) return state
  const locked = lockedSupportUnitIds(found.side, found.formation, rosterSide)
  if (found.formation.supportUnitIds.includes(unitId)) {
    if (locked.includes(unitId)) return state
    return setFormationSupportUnitIds(
      state,
      formationId,
      found.formation.supportUnitIds.filter((entry) => entry !== unitId),
      rosterSide,
    )
  }
  if (!supportCandidateUnitIds(found.side, found.formation, rosterSide).includes(unitId)) {
    return state
  }
  if (
    !locked.includes(unitId) &&
    supportUnitIdsInUse(state, found.side.id, formationId).includes(unitId)
  ) {
    return state
  }
  return setFormationSupportUnitIds(
    state,
    formationId,
    [...found.formation.supportUnitIds, unitId],
    rosterSide,
  )
}

/** Clear non-locked Support units for one formation. */
export function clearFormationSupport(
  state: FormationStateDocument,
  formationId: string,
  rosterSide: FormationRosterSide,
): FormationStateDocument {
  return setFormationSupportUnitIds(state, formationId, [], rosterSide)
}

interface FormationStepEntry {
  hasAv: boolean
  steps: number
  startingSteps: number
}

/**
 * One formation's active (in-play) step entries: in-play intrinsic units plus
 * in-play independents assigned to it. Waiting units are excluded.
 */
function formationStepEntries(
  formation: FormationState,
  rosterFormation: FormationRosterFormation,
  independents: readonly FormationIndependentState[] = [],
  rosterIndependents: readonly FormationRosterIndependent[] = [],
): FormationStepEntry[] {
  const entries: FormationStepEntry[] = []
  for (const unit of formation.units) {
    if (unit.status !== 'in_play') continue
    const rosterUnit = rosterUnitById(rosterFormation, unit.unitId)
    entries.push({
      hasAv: rosterUnit?.hasAv === true,
      steps: unit.steps,
      startingSteps: rosterUnit?.steps ?? unit.steps,
    })
  }
  for (const independent of independents) {
    if (
      independent.status !== 'in_play' ||
      independent.assignedFormationId !== formation.formationId
    ) {
      continue
    }
    const rosterIndependent = rosterIndependents.find(
      (entry) => entry.id === independent.unitId,
    )
    entries.push({
      hasAv: rosterIndependent?.hasAv === true,
      steps: independent.steps,
      startingSteps: rosterIndependent?.steps ?? independent.steps,
    })
  }
  return entries
}

function emptyStepTotals(): FormationStepTotals {
  return {
    steps: 0,
    startingSteps: 0,
    av: { steps: 0, startingSteps: 0 },
    nonAv: { steps: 0, startingSteps: 0 },
  }
}

function addStepTotals(target: FormationStepTotals, source: FormationStepTotals): void {
  target.steps += source.steps
  target.startingSteps += source.startingSteps
  target.av.steps += source.av.steps
  target.av.startingSteps += source.av.startingSteps
  target.nonAv.steps += source.nonAv.steps
  target.nonAv.startingSteps += source.nonAv.startingSteps
}

/** Count a formation's in-play intrinsic units plus its in-play assigned independents. */
export function formationUnitCount(
  formation: FormationState,
  independents: readonly FormationIndependentState[] = [],
): number {
  let count = formation.units.filter((unit) => unit.status === 'in_play').length
  for (const independent of independents) {
    if (
      independent.status === 'in_play' &&
      independent.assignedFormationId === formation.formationId
    ) {
      count += 1
    }
  }
  return count
}

/**
 * Active (in-play) step totals for one formation, split into AV and non-AV
 * lines. Includes in-play intrinsic units and in-play independents assigned to
 * the formation; waiting units are excluded.
 */
export function formationStepTotals(
  formation: FormationState,
  rosterFormation: FormationRosterFormation,
  independents: readonly FormationIndependentState[] = [],
  rosterIndependents: readonly FormationRosterIndependent[] = [],
): FormationStepTotals {
  const totals = emptyStepTotals()
  for (const entry of formationStepEntries(
    formation,
    rosterFormation,
    independents,
    rosterIndependents,
  )) {
    const line = entry.hasAv ? totals.av : totals.nonAv
    line.steps += entry.steps
    line.startingSteps += entry.startingSteps
    totals.steps += entry.steps
    totals.startingSteps += entry.startingSteps
  }
  return totals
}

/** Sum formation step totals across a set of in-play formations. */
export function sumFormationStepTotals(
  formations: readonly {
    formation: FormationState
    rosterFormation: FormationRosterFormation
  }[],
  independents: readonly FormationIndependentState[] = [],
  rosterIndependents: readonly FormationRosterIndependent[] = [],
): FormationStepTotals {
  const totals = emptyStepTotals()
  for (const { formation, rosterFormation } of formations) {
    addStepTotals(
      totals,
      formationStepTotals(formation, rosterFormation, independents, rosterIndependents),
    )
  }
  return totals
}

/**
 * Per-unit step segments for a formation split into AV and non-AV lines.
 * Mirrors `formationStepTotals`: in-play intrinsic units and assigned in-play
 * independents only, classified by the roster `hasAv` flag.
 */
export function formationStepSegments(
  formation: FormationState,
  rosterFormation: FormationRosterFormation,
  independents: readonly FormationIndependentState[] = [],
  rosterIndependents: readonly FormationRosterIndependent[] = [],
): FormationStepSegments {
  const segments: FormationStepSegments = { av: [], nonAv: [] }
  for (const entry of formationStepEntries(
    formation,
    rosterFormation,
    independents,
    rosterIndependents,
  )) {
    const line = entry.hasAv ? segments.av : segments.nonAv
    line.push({ steps: entry.steps, startingSteps: entry.startingSteps })
  }
  return segments
}

/**
 * Derive one side's Dead Pool from held unit state: in-play intrinsic units
 * and in-play side independents (assigned or unassigned) at zero steps. Waiting
 * units and unselected roster formations are excluded; nothing is persisted.
 */
export function deriveDeadPoolForSide(
  rosterSide: FormationRosterSide,
  formations: FormationState[],
  independents: FormationIndependentState[],
): FormationDeadPoolEntry[] {
  const entries: FormationDeadPoolEntry[] = []
  const rosterFormationById = new Map(
    rosterSide.formations.map((formation) => [formation.id, formation]),
  )

  for (const formation of formations) {
    const rosterFormation = rosterFormationById.get(formation.formationId)
    if (!rosterFormation) continue
    const rosterUnitById = new Map(rosterFormation.units.map((unit) => [unit.id, unit]))
    for (const unit of formation.units) {
      if (unit.status !== 'in_play' || unit.steps !== 0) continue
      const rosterUnit = rosterUnitById.get(unit.unitId)
      if (!rosterUnit) continue
      entries.push({
        unitId: unit.unitId,
        name: rosterUnit.name,
        source: 'intrinsic',
        origin: rosterFormation.name,
        steps: unit.steps,
        formationId: formation.formationId,
        startingSteps: rosterUnit.steps,
      })
    }
  }

  const rosterIndependentById = new Map(
    rosterSide.independents.map((unit) => [unit.id, unit]),
  )
  for (const independent of independents) {
    if (independent.status !== 'in_play' || independent.steps !== 0) continue
    const rosterIndependent = rosterIndependentById.get(independent.unitId)
    if (!rosterIndependent) continue
    entries.push({
      unitId: independent.unitId,
      name: rosterIndependent.name,
      source: 'independent',
      origin: 'Independent',
      steps: independent.steps,
      formationId: independent.assignedFormationId,
      startingSteps: rosterIndependent.steps,
    })
  }

  return entries
}

function normalizeFolderName(name: string): string | null {
  const trimmed = name.trim()
  return trimmed.length > 0 ? trimmed : null
}

/** Create a folder on one side with a unique non-empty trimmed name. */
export function createFormationFolder(
  state: FormationStateDocument,
  sideId: string,
  name: string,
): FormationStateDocument {
  const normalized = normalizeFolderName(name)
  if (!normalized) return state
  const side = state.sides.find((entry) => entry.id === sideId)
  if (!side || side.folders.includes(normalized)) return state
  return replaceSideState(state, sideId, { ...side, folders: [...side.folders, normalized] })
}

/**
 * Rename a folder on one side without changing its position in the folder list.
 * Empty, duplicate, and unknown folder names are no-ops.
 */
export function renameFormationFolder(
  state: FormationStateDocument,
  sideId: string,
  folderName: string,
  newName: string,
): FormationStateDocument {
  const normalized = normalizeFolderName(newName)
  if (!normalized) return state
  const side = state.sides.find((entry) => entry.id === sideId)
  if (!side || !side.folders.includes(folderName)) return state
  if (folderName === normalized || side.folders.includes(normalized)) return state
  return replaceSideState(state, sideId, {
    ...side,
    folders: side.folders.map((name) => (name === folderName ? normalized : name)),
    formations: side.formations.map((formation) =>
      formation.folder === folderName ? { ...formation, folder: normalized } : formation,
    ),
  })
}

/** Delete a folder on one side, moving its formations to Unfiled. Empty folders persist until deleted. */
export function deleteFormationFolder(
  state: FormationStateDocument,
  sideId: string,
  folderName: string,
): FormationStateDocument {
  const side = state.sides.find((entry) => entry.id === sideId)
  if (!side || !side.folders.includes(folderName)) return state
  const hasMembers = side.formations.some((formation) => formation.folder === folderName)
  return replaceSideState(state, sideId, {
    ...side,
    folders: side.folders.filter((name) => name !== folderName),
    formations: hasMembers
      ? side.formations.map((formation) =>
          formation.folder === folderName ? { ...formation, folder: null } : formation,
        )
      : side.formations,
  })
}

/** Assign an in-play formation to a folder on its side, or `null` for Unfiled. */
export function setFormationFolder(
  state: FormationStateDocument,
  formationId: string,
  folder: string | null,
): FormationStateDocument {
  const found = findFormationState(state, formationId)
  if (!found) return state
  let nextFolder: string | null = null
  if (folder !== null) {
    const normalized = normalizeFolderName(folder)
    if (!normalized || !found.side.folders.includes(normalized)) return state
    nextFolder = normalized
  }
  if (found.formation.folder === nextFolder) return state
  return updateFormationState(state, formationId, (formation) => ({
    ...formation,
    folder: nextFolder,
  }))
}

/** In-play formations on one side assigned to a folder, or Unfiled when `folder` is null. */
export function formationsInFolder(
  side: FormationSideState,
  folder: string | null,
): FormationState[] {
  return side.formations.filter((formation) => formation.folder === folder)
}

/** Summary counts for one folder, or Unfiled when `folder` is null. */
export function formationFolderSummary(
  rosterSide: FormationRosterSide,
  side: FormationSideState,
  folder: string | null,
): FormationFolderSummary {
  const rosterFormationById = new Map(
    rosterSide.formations.map((formation) => [formation.id, formation]),
  )
  const summary: FormationFolderSummary = {
    folder,
    formationCount: 0,
    unitCount: 0,
    steps: 0,
    startingSteps: 0,
    av: { steps: 0, startingSteps: 0 },
    nonAv: { steps: 0, startingSteps: 0 },
  }
  const included: Array<{
    formation: FormationState
    rosterFormation: FormationRosterFormation
  }> = []
  for (const formation of formationsInFolder(side, folder)) {
    const rosterFormation = rosterFormationById.get(formation.formationId)
    if (!rosterFormation) continue
    summary.formationCount += 1
    summary.unitCount += formationUnitCount(formation, side.independents)
    included.push({ formation, rosterFormation })
  }
  const totals = sumFormationStepTotals(
    included,
    side.independents,
    rosterSide.independents,
  )
  addStepTotals(summary, totals)
  return summary
}

/** Summary counts for every folder on one side in order, followed by Unfiled. */
export function formationFolderSummaries(
  rosterSide: FormationRosterSide,
  side: FormationSideState,
): FormationFolderSummary[] {
  return [
    ...side.folders.map((folder) => formationFolderSummary(rosterSide, side, folder)),
    formationFolderSummary(rosterSide, side, null),
  ]
}

/** Deep-copy the current document into the canonical version 3 wire shape. */
export function serializeFormationState(state: FormationStateDocument): FormationStateDocument {
  return {
    version: FORMATION_STATE_VERSION,
    roster: snapshotFormationRoster(state.roster),
    sides: state.sides.map((side) => ({
      id: side.id,
      unassignedArtilleryPoints: side.unassignedArtilleryPoints,
      folders: [...side.folders],
      formations: side.formations.map((formation) => ({
        formationId: formation.formationId,
        folder: formation.folder,
        fatigue: formation.fatigue,
        preparedDefense: formation.preparedDefense,
        msrBlockedLevel: formation.msrBlockedLevel,
        done: formation.done,
        assignedArtilleryPoints: formation.assignedArtilleryPoints,
        supportUnitIds: [...formation.supportUnitIds],
        units: formation.units.map((unit) => ({
          unitId: unit.unitId,
          status: unit.status,
          steps: unit.steps,
        })),
      })),
      independents: side.independents.map((independent) => ({
        unitId: independent.unitId,
        status: independent.status,
        steps: independent.steps,
        assignedFormationId: independent.assignedFormationId,
      })),
    })),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

export interface ParsedFormationStateDocument {
  version: typeof FORMATION_STATE_VERSION
  roster: FormationRoster
  sides: unknown[]
}

export type FormationStateParseResult =
  | { ok: true; document: ParsedFormationStateDocument }
  | { ok: false; reason: 'missing-version' | 'unsupported-version' | 'malformed'; message: string }

/**
 * Validate the version-3 document envelope and embedded roster snapshot.
 * Entry-level matching against the embedded snapshot is tolerant and happens in
 * `loadFormationState`.
 */
export function parseFormationStateDocument(content: unknown): FormationStateParseResult {
  if (!isRecord(content)) {
    return {
      ok: false,
      reason: 'malformed',
      message: 'Saved formation state is malformed and could not be loaded.',
    }
  }

  const version = content['version']
  if (version === undefined || version === null) {
    return {
      ok: false,
      reason: 'missing-version',
      message: 'Saved formation state is missing a version and could not be loaded.',
    }
  }

  if (version !== FORMATION_STATE_VERSION) {
    return {
      ok: false,
      reason: 'unsupported-version',
      message: `Saved formation state version ${String(version)} is not supported and could not be loaded.`,
    }
  }

  const roster = parseFormationRoster(content['roster'])
  if (!roster) {
    return {
      ok: false,
      reason: 'malformed',
      message: 'Saved formation state roster snapshot is malformed and could not be loaded.',
    }
  }

  const sides = content['sides']
  if (!Array.isArray(sides)) {
    return {
      ok: false,
      reason: 'malformed',
      message: 'Saved formation state is malformed and could not be loaded.',
    }
  }

  return {
    ok: true,
    document: { version: FORMATION_STATE_VERSION, roster, sides },
  }
}

export interface FormationStateLoadResult {
  document: FormationStateDocument
  loadable: boolean
  warning: string | null
  skipped: string[]
}

function parseNonNegativeInteger(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return fallback
  return value
}

function parseSteps(value: unknown, rosterSteps: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return rosterSteps
  return Math.min(Math.max(value, 0), rosterSteps)
}

function parseFatigue(value: unknown): FormationFatigue {
  if (value === 'fresh') return 'fresh'
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 4) {
    return value as FormationFatigue
  }
  return 0
}

function parseMsr(value: unknown): FormationMsrBlockedLevel {
  if (value === 0 || value === 1 || value === 2) return value
  return 0
}

function parseBoolean(value: unknown): boolean {
  return value === true
}

function skippedEntriesWarning(skipped: string[]): string {
  const unique = [...new Set(skipped)]
  return `Some saved formation state entries could not be matched to the roster snapshot and were skipped: ${unique.join(', ')}.`
}

/**
 * Tolerantly load a saved version-3 document. The embedded roster snapshot is
 * authoritative; `roster` is only used to build an empty document when the
 * saved content is rejected. Unsupported/missing versions or malformed content
 * start empty with a warning; unknown references inside a valid snapshot are
 * skipped while valid entries load.
 */
export function loadFormationState(roster: FormationRoster, content: unknown): FormationStateLoadResult {
  const parsed = parseFormationStateDocument(content)
  if (!parsed.ok) {
    return {
      document: createEmptyFormationState(roster),
      loadable: false,
      warning: parsed.message,
      skipped: [],
    }
  }

  const snapshot = parsed.document.roster
  const skipped: string[] = []
  const rosterSideById = new Map(snapshot.sides.map((side) => [side.id, side]))
  const savedSideById = new Map<string, Record<string, unknown>>()

  for (const rawSide of parsed.document.sides) {
    if (!isRecord(rawSide) || !isNonEmptyString(rawSide['id'])) {
      skipped.push('invalid side entry')
      continue
    }
    const sideId = rawSide['id']
    if (!rosterSideById.has(sideId)) {
      skipped.push(`side "${sideId}"`)
      continue
    }
    if (savedSideById.has(sideId)) {
      skipped.push(`duplicate side "${sideId}"`)
      continue
    }
    savedSideById.set(sideId, rawSide)
  }

  const sides: FormationSideState[] = snapshot.sides.map((rosterSide) => {
    const rawSide = savedSideById.get(rosterSide.id)
    if (!rawSide) {
      return {
        id: rosterSide.id,
        unassignedArtilleryPoints: 0,
        folders: [],
        formations: [],
        independents: rosterSide.independents.map((unit) => defaultIndependentState(unit)),
      }
    }

    return loadSide(rosterSide, rawSide, skipped)
  })

  const uniqueSkipped = [...new Set(skipped)]
  return {
    document: {
      version: FORMATION_STATE_VERSION,
      roster: snapshotFormationRoster(snapshot),
      sides,
    },
    loadable: true,
    warning: uniqueSkipped.length > 0 ? skippedEntriesWarning(uniqueSkipped) : null,
    skipped: uniqueSkipped,
  }
}

function loadSide(
  rosterSide: FormationRosterSide,
  rawSide: Record<string, unknown>,
  skipped: string[],
): FormationSideState {
  const unassignedArtilleryPoints = parseNonNegativeInteger(
    rawSide['unassignedArtilleryPoints'],
    0,
  )
  const folders: string[] = []
  const rawFolders = rawSide['folders']
  if (rawFolders !== undefined && !Array.isArray(rawFolders)) {
    skipped.push('invalid folder list')
  }
  if (Array.isArray(rawFolders)) {
    for (const rawFolder of rawFolders) {
      if (typeof rawFolder !== 'string' || rawFolder.trim().length === 0) {
        skipped.push('invalid folder entry')
        continue
      }
      const name = rawFolder.trim()
      if (folders.includes(name)) {
        skipped.push(`duplicate folder "${name}"`)
        continue
      }
      folders.push(name)
    }
  }

  const rawFormations = Array.isArray(rawSide['formations']) ? rawSide['formations'] : []
  const rosterFormationById = new Map(
    rosterSide.formations.map((formation) => [formation.id, formation]),
  )
  const validFormations: Array<{
    rosterFormation: FormationRosterFormation
    rawFormation: Record<string, unknown>
  }> = []
  const seenFormationIds = new Set<string>()

  for (const rawFormation of rawFormations) {
    if (!isRecord(rawFormation) || !isNonEmptyString(rawFormation['formationId'])) {
      skipped.push('invalid formation entry')
      continue
    }
    const formationId = rawFormation['formationId']
    const rosterFormation = rosterFormationById.get(formationId)
    if (!rosterFormation) {
      skipped.push(`formation "${formationId}"`)
      continue
    }
    if (seenFormationIds.has(formationId)) {
      skipped.push(`duplicate formation "${formationId}"`)
      continue
    }
    seenFormationIds.add(formationId)
    validFormations.push({ rosterFormation, rawFormation })
  }

  const rawIndependents = Array.isArray(rawSide['independents']) ? rawSide['independents'] : []
  const rawIndependentById = new Map<string, Record<string, unknown>>()
  const rosterIndependentIds = new Set(rosterSide.independents.map((unit) => unit.id))
  const seenIndependentIds = new Set<string>()

  for (const rawIndependent of rawIndependents) {
    if (!isRecord(rawIndependent) || !isNonEmptyString(rawIndependent['unitId'])) {
      skipped.push('invalid independent entry')
      continue
    }
    const unitId = rawIndependent['unitId']
    if (!rosterIndependentIds.has(unitId)) {
      skipped.push(`unit "${unitId}"`)
      continue
    }
    if (seenIndependentIds.has(unitId)) {
      skipped.push(`duplicate unit "${unitId}"`)
      continue
    }
    seenIndependentIds.add(unitId)
    rawIndependentById.set(unitId, rawIndependent)
  }

  const independents = rosterSide.independents.map((rosterIndependent) => {
    const rawIndependent = rawIndependentById.get(rosterIndependent.id)
    if (!rawIndependent) return defaultIndependentState(rosterIndependent)

    const status = rawIndependent['status'] === 'in_play' ? 'in_play' : 'waiting'
    const rawAssignment = rawIndependent['assignedFormationId']
    let assignedFormationId: string | null = null
    if (isNonEmptyString(rawAssignment)) {
      if (!seenFormationIds.has(rawAssignment)) {
        skipped.push(`assignment target "${rawAssignment}"`)
      } else if (status === 'waiting') {
        skipped.push(`assignment for waiting unit "${rosterIndependent.id}"`)
      } else if (rosterIndependent.static) {
        skipped.push(`assignment for static unit "${rosterIndependent.id}"`)
      } else {
        assignedFormationId = rawAssignment
      }
    }

    return {
      unitId: rosterIndependent.id,
      status,
      steps: parseSteps(rawIndependent['steps'], rosterIndependent.steps),
      assignedFormationId,
    } satisfies FormationIndependentState
  })

  const usedSupportIds = new Set<string>()
  const formations = validFormations.map(({ rosterFormation, rawFormation }) =>
    loadFormation(
      rosterFormation,
      rawFormation,
      folders,
      independents,
      rosterSide,
      usedSupportIds,
      skipped,
    ),
  )

  return {
    id: rosterSide.id,
    unassignedArtilleryPoints,
    folders,
    formations,
    independents,
  }
}

function loadFormation(
  rosterFormation: FormationRosterFormation,
  rawFormation: Record<string, unknown>,
  folders: readonly string[],
  independents: FormationIndependentState[],
  rosterSide: FormationRosterSide,
  usedSupportIds: Set<string>,
  skipped: string[],
): FormationState {
  const rawUnits = Array.isArray(rawFormation['units']) ? rawFormation['units'] : []
  const rawUnitById = new Map<string, Record<string, unknown>>()
  const rosterUnitIds = new Set(rosterFormation.units.map((unit) => unit.id))
  const seenUnitIds = new Set<string>()

  for (const rawUnit of rawUnits) {
    if (!isRecord(rawUnit) || !isNonEmptyString(rawUnit['unitId'])) {
      skipped.push('invalid unit entry')
      continue
    }
    const unitId = rawUnit['unitId']
    if (!rosterUnitIds.has(unitId)) {
      skipped.push(`unit "${unitId}"`)
      continue
    }
    if (seenUnitIds.has(unitId)) {
      skipped.push(`duplicate unit "${unitId}"`)
      continue
    }
    seenUnitIds.add(unitId)
    rawUnitById.set(unitId, rawUnit)
  }

  const units: FormationUnitState[] = rosterFormation.units.map((rosterUnit) => {
    const rawUnit = rawUnitById.get(rosterUnit.id)
    if (!rawUnit) {
      return { unitId: rosterUnit.id, status: 'in_play', steps: rosterUnit.steps }
    }
    return {
      unitId: rosterUnit.id,
      status: rawUnit['status'] === 'waiting' ? 'waiting' : 'in_play',
      steps: parseSteps(rawUnit['steps'], rosterUnit.steps),
    }
  })

  const allowedSupportIds = new Set<string>()
  for (const unit of units) {
    if (unit.status !== 'in_play') continue
    if (rosterUnitById(rosterFormation, unit.unitId)?.hasAv !== true) continue
    allowedSupportIds.add(unit.unitId)
  }
  for (const independent of independents) {
    if (
      independent.status !== 'in_play' ||
      independent.assignedFormationId !== rosterFormation.id
    ) {
      continue
    }
    const rosterIndependent = rosterIndependentById(rosterSide, independent.unitId)
    if (!rosterIndependent?.hasAv || rosterIndependent.static) continue
    allowedSupportIds.add(independent.unitId)
  }
  const lockedSupportIds = [...allowedSupportIds].filter((unitId) => {
    const intrinsic = rosterUnitById(rosterFormation, unitId)
    if (intrinsic) return intrinsic.supportOnly
    return rosterIndependentById(rosterSide, unitId)?.supportOnly === true
  })
  const supportUnitIds: string[] = []
  const rawSupportIds = Array.isArray(rawFormation['supportUnitIds'])
    ? rawFormation['supportUnitIds']
    : []

  for (const rawSupportId of rawSupportIds) {
    if (!isNonEmptyString(rawSupportId)) {
      skipped.push('invalid support unit entry')
      continue
    }
    if (!allowedSupportIds.has(rawSupportId) || usedSupportIds.has(rawSupportId)) {
      skipped.push(`unit "${rawSupportId}"`)
      continue
    }
    usedSupportIds.add(rawSupportId)
    supportUnitIds.push(rawSupportId)
  }
  for (const lockedId of lockedSupportIds) {
    if (supportUnitIds.includes(lockedId) || usedSupportIds.has(lockedId)) continue
    usedSupportIds.add(lockedId)
    supportUnitIds.push(lockedId)
  }

  const assignedArtilleryPoints = parseNonNegativeInteger(
    rawFormation['assignedArtilleryPoints'],
    0,
  )

  let folder: string | null = null
  const rawFolder = rawFormation['folder']
  if (Array.isArray(rawFolder)) {
    skipped.push(`duplicate folder assignment for formation "${rosterFormation.id}"`)
  } else if (rawFolder !== undefined && rawFolder !== null) {
    if (!isNonEmptyString(rawFolder)) {
      skipped.push(`invalid folder assignment for formation "${rosterFormation.id}"`)
    } else {
      const folderName = rawFolder.trim()
      if (!folders.includes(folderName)) {
        skipped.push(`folder "${rawFolder}"`)
      } else {
        folder = folderName
      }
    }
  }

  return {
    formationId: rosterFormation.id,
    folder,
    fatigue: parseFatigue(rawFormation['fatigue']),
    preparedDefense: parseBoolean(rawFormation['preparedDefense']),
    msrBlockedLevel: parseMsr(rawFormation['msrBlockedLevel']),
    done: parseBoolean(rawFormation['done']),
    assignedArtilleryPoints,
    supportUnitIds,
    units,
  }
}
