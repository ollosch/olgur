import type {
  FormationRoster,
  FormationRosterFormation,
  FormationRosterIndependent,
  FormationRosterSide,
  FormationRosterUnit,
  FormationSupportType,
} from '@/tools/formation-manager/types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isStepCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
}

function parseBooleanFlag(
  record: Record<string, unknown>,
  field: 'hasAv' | 'supportOnly' | 'static',
): boolean | null {
  const value = record[field]
  if (value === undefined) return false
  return typeof value === 'boolean' ? value : null
}

function isFormationSupportType(value: unknown): value is FormationSupportType {
  return value === 'red' || value === 'limited' || value === 'standOff'
}

function parseSupportType(
  record: Record<string, unknown>,
  hasAv: boolean,
): FormationSupportType | null | undefined {
  const value = record['supportType']
  if (hasAv) return isFormationSupportType(value) ? value : undefined
  if (value === undefined || value === null) return null
  return undefined
}

interface ParsedUnitFlags {
  hasAv: boolean
  supportOnly: boolean
  static: boolean
  supportType: FormationSupportType | null
}

function parseUnitFlags(record: Record<string, unknown>): ParsedUnitFlags | null {
  const hasAv = parseBooleanFlag(record, 'hasAv')
  const supportOnly = parseBooleanFlag(record, 'supportOnly')
  const staticFlag = parseBooleanFlag(record, 'static')
  if (hasAv === null || supportOnly === null || staticFlag === null) return null

  const supportType = parseSupportType(record, hasAv)
  if (supportType === undefined) return null
  return { hasAv, supportOnly, static: staticFlag, supportType }
}

function parseUnit(value: unknown): FormationRosterUnit | null {
  if (!isRecord(value) || !isNonEmptyString(value['id']) || !isNonEmptyString(value['name'])) {
    return null
  }
  if (!isStepCount(value['steps'])) return null
  const flags = parseUnitFlags(value)
  if (!flags) return null

  return { id: value['id'], name: value['name'], steps: value['steps'], ...flags }
}

function parseIndependent(value: unknown): FormationRosterIndependent | null {
  if (!isRecord(value) || !isNonEmptyString(value['id']) || !isNonEmptyString(value['name'])) {
    return null
  }
  if (!isStepCount(value['steps'])) return null
  const flags = parseUnitFlags(value)
  if (!flags) return null

  return { id: value['id'], name: value['name'], steps: value['steps'], ...flags }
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
        !isHexColor(rawFormation['color']) ||
        !isStepCount(rawFormation['intrinsicArtillery']) ||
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

      formations.push({
        id: formationId,
        name: rawFormation['name'],
        color: rawFormation['color'],
        intrinsicArtillery: rawFormation['intrinsicArtillery'],
        units,
      })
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

/** Deep-copy a roster into a standalone snapshot suitable for embedding in state. */
export function snapshotFormationRoster(roster: FormationRoster): FormationRoster {
  const snapshotUnit = (unit: FormationRosterUnit): FormationRosterUnit => ({
    id: unit.id,
    name: unit.name,
    steps: unit.steps,
    hasAv: unit.hasAv,
    supportOnly: unit.supportOnly,
    static: unit.static,
    supportType: unit.supportType,
  })
  return {
    id: roster.id,
    name: roster.name,
    sides: roster.sides.map((side) => ({
      id: side.id,
      name: side.name,
      formations: side.formations.map((formation) => ({
        id: formation.id,
        name: formation.name,
        color: formation.color,
        intrinsicArtillery: formation.intrinsicArtillery,
        units: formation.units.map(snapshotUnit),
      })),
      independents: side.independents.map(snapshotUnit),
    })),
  }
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

const formationNameCollator = new Intl.Collator('en', {
  numeric: true,
  sensitivity: 'base',
})

/** Compare formation names naturally and case-insensitively. */
export function compareFormationNames(a: string, b: string): number {
  return formationNameCollator.compare(a, b)
}

/** Return a naturally sorted copy of items by display name. */
export function sortByFormationName<T>(
  items: readonly T[],
  getName: (item: T) => string,
): T[] {
  return [...items].sort((a, b) => compareFormationNames(getName(a), getName(b)))
}
