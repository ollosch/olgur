/**
 * System-agnostic Sequence of Play content contract.
 *
 * Node kinds are discriminated structurally (no `type` field), matching the
 * stored JSON shape. Every `SopLine` is one original sentence rendered as one
 * block line.
 */

export type SopCondition = string | SopCondition[] | { any: SopCondition[] }

export interface SopTextNode {
  text: string
  tags?: SopCondition
}

export interface SopSpanNode {
  tags: SopCondition
  nodes: SopNode[]
}

export interface SopTermRef {
  ref: string
  tags?: SopCondition
}

export interface SopTermNode {
  term: string
  refs: SopTermRef[]
}

export interface SopNestedListNode {
  list: SopLine[]
  tags?: SopCondition
  prefix?: string
  suffix?: string
  separator?: string
}

export type SopNode = SopTextNode | SopSpanNode | SopTermNode | SopNestedListNode

export interface SopLine {
  nodes: SopNode[]
}

export interface SopTopic {
  slug: string
  label: string
  ref: string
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
  ref: string
  actor?: string | null
  lines: SopLine[]
}

export interface SopPart {
  slug: string
  label: string
  steps: SopStep[]
}

export interface SopPhase {
  slug: string
  label: string
  marker?: SopMarker
  description?: SopLine[]
  parts: SopPart[]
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
 * In-memory viewer UI state remembered per SOP for the current session.
 * Serializes to plain JSON with arrays when future Tool/Scenario hooks persist it.
 */
export interface SopViewerState {
  searchQuery: string
  expandedSections: Set<string>
  expandedGroups: Set<string>
}
