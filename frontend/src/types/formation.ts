/** Formation roster Game data and Formation Manager state types. */

export type FormationSupportType = 'red' | 'limited' | 'standOff'

export interface FormationRosterUnit {
  id: string
  name: string
  steps: number
  hasAv: boolean
  supportOnly: boolean
  static: boolean
  supportType: FormationSupportType | null
}

export interface FormationRosterFormation {
  id: string
  name: string
  /** Formation counter-bar colour as a `#rrggbb` hex string. */
  color: string
  intrinsicArtillery: number
  units: FormationRosterUnit[]
}

export interface FormationRosterIndependent {
  id: string
  name: string
  steps: number
  hasAv: boolean
  supportOnly: boolean
  static: boolean
  supportType: FormationSupportType | null
}

export interface FormationRosterSide {
  id: string
  name: string
  formations: FormationRosterFormation[]
  independents: FormationRosterIndependent[]
}

export interface FormationRoster {
  id: string
  name: string
  sides: FormationRosterSide[]
}

export type FormationUnitStatus = 'in_play' | 'waiting'

export type FormationFatigue = 'fresh' | 0 | 1 | 2 | 3 | 4

export type FormationMsrBlockedLevel = 0 | 1 | 2

export const FORMATION_STATE_VERSION = 3 as const

export const FORMATION_FATIGUE_LEVELS: readonly FormationFatigue[] = ['fresh', 0, 1, 2, 3, 4]

export interface FormationUnitState {
  unitId: string
  status: FormationUnitStatus
  steps: number
}

export interface FormationState {
  formationId: string
  folder: string | null
  fatigue: FormationFatigue
  preparedDefense: boolean
  msrBlockedLevel: FormationMsrBlockedLevel
  done: boolean
  assignedArtilleryPoints: number
  supportUnitIds: string[]
  units: FormationUnitState[]
}

export interface FormationIndependentState {
  unitId: string
  status: FormationUnitStatus
  steps: number
  assignedFormationId: string | null
}

export interface FormationSideState {
  id: string
  unassignedArtilleryPoints: number
  folders: string[]
  formations: FormationState[]
  independents: FormationIndependentState[]
}

export interface FormationStateDocument {
  version: typeof FORMATION_STATE_VERSION
  roster: FormationRoster
  sides: FormationSideState[]
}

export interface FormationStepLineTotals {
  steps: number
  startingSteps: number
}

export interface FormationStepSegment {
  steps: number
  startingSteps: number
}

export interface FormationStepSegments {
  av: FormationStepSegment[]
  nonAv: FormationStepSegment[]
}

export interface FormationStepTotals extends FormationStepLineTotals {
  av: FormationStepLineTotals
  nonAv: FormationStepLineTotals
}

export interface FormationFolderSummary extends FormationStepTotals {
  /** Folder name, or `null` for Unfiled formations. */
  folder: string | null
  formationCount: number
  unitCount: number
}

export type FormationSupportUnitSource = 'intrinsic' | 'independent'

export interface FormationSupportCandidate {
  unitId: string
  name: string
  source: FormationSupportUnitSource
  steps: number
  startingSteps: number
  supportOnly: boolean
}

export interface FormationArtilleryDestination {
  formationId: string
  name: string
  assignedArtilleryPoints: number
  intrinsicArtillery: number
}

export type FormationDeadPoolUnitSource = 'intrinsic' | 'independent'

export interface FormationDeadPoolEntry {
  unitId: string
  name: string
  source: FormationDeadPoolUnitSource
  origin: string
  steps: number
  formationId: string | null
  startingSteps: number
}
