/**
 * System-agnostic Sequence of Play content contract.
 *
 * Every inline node declares an explicit `type`. A `SopLine` is one original
 * sentence rendered as one block line, stored as a plain node array.
 */

export type SopCondition = string | SopCondition[] | { any: SopCondition[] }

/** One sentence line = array of inline nodes. */
export type SopLine = SopNode[]

export type SopNode = SopTextNode | SopGroupNode | SopRuleNode | SopLinksNode | SopListNode

export interface SopTextNode {
  type: 'text'
  content: string
  tags?: SopCondition
}

export interface SopGroupNode {
  type: 'group'
  nodes: SopNode[]
  tags?: SopCondition
}

export interface SopRuleNode {
  type: 'rule'
  ref: string
  tags?: SopCondition
}

export interface SopRuleRef {
  ref: string
  tags?: SopCondition
}

export interface SopLinksNode {
  type: 'links'
  label?: string
  labelSeparator?: string
  separator?: string
  refs: SopRuleRef[]
  tags?: SopCondition
}

export type SopListDelimiter = 'brace' | 'bracket' | 'parenthesis' | 'none'

export interface SopListNode {
  type: 'list'
  delimiter: SopListDelimiter
  items: SopLine[]
  tags?: SopCondition
}

export interface SopTopic {
  slug: string
  label: string
  ref?: string
}

export interface SopTopicGroup extends SopTopic {
  topics: SopTopic[]
}

export interface SopPreGameItem {
  indent?: number
  lines: SopLine[]
}

export interface SopPreGame {
  label: string
  tags?: SopCondition
  description?: SopLine[]
  items?: SopPreGameItem[]
}

export interface SopMarker {
  text: string
  tags?: SopCondition
}

export interface SopStep {
  number?: string
  actor?: string | null
  lines: SopLine[]
}

export interface SopPart {
  label: string
  steps: SopStep[]
}

export interface SopPhase {
  label: string
  marker?: SopMarker
  description?: SopLine[]
  steps?: SopStep[]
  parts?: SopPart[]
}

export interface SopDocument {
  title: string
  presentation?: { nestedLists?: SopNestedListMode }
  topics?: { groups: SopTopicGroup[] }
  intro?: SopLine[]
  pre_game?: SopPreGame
  phases: SopPhase[]
}

export type SopNestedListMode = 'inline' | 'popup'

export interface SopPreferenceState {
  hiddenTopics: string[]
  nestedLists: SopNestedListMode | null
}

/**
 * In-memory session viewer UI state remembered per SOP while the app is open.
 */
export interface SopViewerState {
  searchQuery: string
  expandedSections: Set<string>
  expandedGroups: Set<string>
}
