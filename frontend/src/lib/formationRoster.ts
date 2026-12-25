import type {
  FormationRoster,
  FormationRosterFormation,
  FormationRosterIndependent,
  FormationRosterSide,
  FormationRosterUnit,
} from '@/types/formation'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isStepCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function parseUnit(value: unknown): FormationRosterUnit | null {
  if (!isRecord(value) || !isNonEmptyString(value['id']) || !isNonEmptyString(value['name'])) {
    return null
  }
  if (!isStepCount(value['steps'])) return null

  return { id: value['id'], name: value['name'], steps: value['steps'] }
}

function parseIndependent(value: unknown): FormationRosterIndependent | null {
  if (!isRecord(value) || !isNonEmptyString(value['id']) || !isNonEmptyString(value['name'])) {
    return null
  }
  if (!isStepCount(value['steps'])) return null

  return { id: value['id'], name: value['name'], steps: value['steps'] }
}

/**
 * Parse and validate a formation roster Game data record. The backend stores
 * the roster opaquely; the frontend owns this shape check and returns null for
 * malformed content so the toolbar simply treats the roster as unavailable.
 */
export function parseFormationRoster(content: unknown): FormationRoster | null {
  if (!isRecord(content) || !isNonEmptyString(content['id']) || !isNonEmptyString(content['name'])) {
    return null
  }
  const rawSides = content['sides']
  if (!Array.isArray(rawSides)) return null

  const seenSideIds = new Set<string>()
  const seenFormationIds = new Set<string>()
  const sides: FormationRosterSide[] = []

  for (const rawSide of rawSides) {
    if (
      !isRecord(rawSide) ||
      !isNonEmptyString(rawSide['id']) ||
      !isNonEmptyString(rawSide['name']) ||
      seenSideIds.has(rawSide['id']) ||
      !Array.isArray(rawSide['formations']) ||
      !Array.isArray(rawSide['independents'])
    ) {
      return null
    }

    const sideId = rawSide['id']
    seenSideIds.add(sideId)
    const seenUnitIds = new Set<string>()
    const formations: FormationRosterFormation[] = []

    for (const rawFormation of rawSide['formations']) {
      if (
        !isRecord(rawFormation) ||
        !isNonEmptyString(rawFormation['id']) ||
        !isNonEmptyString(rawFormation['name']) ||
        seenFormationIds.has(rawFormation['id']) ||
        !Array.isArray(rawFormation['units'])
      ) {
        return null
      }

      const formationId = rawFormation['id']
      seenFormationIds.add(formationId)
      const units: FormationRosterUnit[] = []
      for (const rawUnit of rawFormation['units']) {
        const unit = parseUnit(rawUnit)
        if (!unit || seenUnitIds.has(unit.id)) return null
        seenUnitIds.add(unit.id)
        units.push(unit)
      }

      formations.push({ id: formationId, name: rawFormation['name'], units })
    }

    const independents: FormationRosterIndependent[] = []
    for (const rawIndependent of rawSide['independents']) {
      const independent = parseIndependent(rawIndependent)
      if (!independent || seenUnitIds.has(independent.id)) return null
      seenUnitIds.add(independent.id)
      independents.push(independent)
    }

    sides.push({ id: sideId, name: rawSide['name'], formations, independents })
  }

  return { id: content['id'], name: content['name'], sides }
}

export function findRosterFormation(
  roster: FormationRoster,
  formationId: string,
): { side: FormationRosterSide; formation: FormationRosterFormation } | null {
  for (const side of roster.sides) {
    const formation = side.formations.find((entry) => entry.id === formationId)
    if (formation) return { side, formation }
  }
  return null
}
