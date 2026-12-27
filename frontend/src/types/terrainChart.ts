/**
 * Versioned static schema for the ASL Terrain Effects Chart (TEC).
 *
 * Canonical data is authored from the official PDF charts. `cells` maps every
 * canonical column id to its printed cell text, including the `rule` and
 * `terrain` row-label columns so the map always covers all 16 columns.
 * Printed line breaks inside a cell are preserved as `\n`.
 */

export type TerrainColumnGroup = 'identity' | 'fire' | 'mf' | 'mp' | 'misc'

export type TerrainColumnId =
  | 'rule'
  | 'terrain'
  | 'example'
  | 'los'
  | 'tem'
  | 'infantry'
  | 'cavalry'
  | 'horse_drawn'
  | 'motorcycle'
  | 'armored_car'
  | 'fully_tracked'
  | 'halftrack'
  | 'truck'
  | 'kindle'
  | 'fortifiable'
  | 'notes'

export interface TerrainColumn {
  id: TerrainColumnId
  label: string
  group: TerrainColumnGroup
  /** Terrain is fixed as the row-label column and must always remain visible. */
  defaultVisible: boolean
}

/** Serializable Terrain Effects Chart preferences stored per membership or device. */
export interface TerrainChartPreferenceState {
  pto: boolean
  dto: boolean
  bookmarks: string[]
}

export type TerrainChartId = 'B' | 'F' | 'G'

export type TerrainChartKind = 'base' | 'dto' | 'pto'

export interface TerrainRowFlags {
  /** Terrain name printed in red (Concealment Terrain, A12.12). */
  concealment: boolean
  /** Terrain name printed underlined (-1 Rally DRM, A10.61). */
  rallyDrm: boolean
}

export type TerrainRowCells = Record<TerrainColumnId, string>

export interface TerrainRow {
  /** Chart prefix + kebab-case slug of the canonical printed terrain label. */
  id: string
  /** Printed rule number, e.g. `12.`, `13.1`, `D10.`. */
  rule: string
  /** Printed terrain name without chapter/cross-reference parentheticals. */
  label: string
  /** Cross-reference parenthetical such as `(B9.6)`, when printed with the label. */
  crossRef?: string
  flags: TerrainRowFlags
  cells: TerrainRowCells
}

export interface TerrainChart {
  id: TerrainChartId
  title: string
  kind: TerrainChartKind
  /** Rows in official PDF rule-number source order. */
  rows: TerrainRow[]
  /** Legend/notes lines printed alongside the chart. */
  legend: string[]
  /** Chart-level narrative printed with the chart, if any. */
  notes?: string[]
}

export interface TerrainEffectsChartDocument {
  version: 1
  columns: TerrainColumn[]
  /** Charts in canonical order: B, F (DTO), G (PTO). */
  charts: TerrainChart[]
}
