export type ToolSurfaceKind =
  | 'sop'
  | 'table'
  | 'formation-manager'
  | 'terrain-chart'
  | 'tank'

export const TOOL_DESCRIPTIONS: Record<ToolSurfaceKind, string> = {
  sop: 'Sequence of Play',
  table: 'Table',
  'formation-manager': 'Formation Manager',
  'terrain-chart': 'Terrain Effects Chart',
  tank: 'Tank Tool',
}

export interface ToolSurfaceChrome {
  readonly tool: ToolSurfaceKind
  readonly title: string
  readonly pinned: boolean
  readonly compact: boolean
  readonly togglePinned: () => void
  readonly close: () => void
}
