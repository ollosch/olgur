/**
 * Pure Sequence of Play helpers: condition evaluation, visible text, and
 * visible-container filtering. No Vue imports.
 */

import type {
  SopCondition,
  SopDocument,
  SopLine,
  SopNestedListNode,
  SopNode,
  SopPart,
  SopPhase,
  SopPreGame,
  SopPreGameItem,
  SopSpanNode,
  SopStep,
  SopTermNode,
  SopTermRef,
  SopTextNode,
} from '@/types/sop'

export interface SopVisibilityContext {
  hiddenTopics: ReadonlySet<string>
  knownTopics: ReadonlySet<string>
}

/**
 * Build the visibility context for one document. Hidden topic slugs only
 * suppress tags that exist in the document's own topic taxonomy.
 */
export function createSopVisibility(
  content: SopDocument,
  hiddenTopics: readonly string[] = [],
): SopVisibilityContext {
  const knownTopics = new Set<string>()
  for (const group of content.topics?.groups ?? []) {
    knownTopics.add(group.slug)
    for (const topic of group.topics) knownTopics.add(topic.slug)
  }

  return { hiddenTopics: new Set(hiddenTopics), knownTopics }
}

export function isConditionVisible(
  condition: SopCondition | undefined,
  visibility: SopVisibilityContext,
): boolean {
  if (condition === undefined) return true
  if (typeof condition === 'string') {
    if (condition === 'TODO') return true
    return !(visibility.knownTopics.has(condition) && visibility.hiddenTopics.has(condition))
  }
  if (Array.isArray(condition)) {
    return condition.every((item) => isConditionVisible(item, visibility))
  }
  return condition.any.some((item) => isConditionVisible(item, visibility))
}

export function isTextNode(node: SopNode): node is SopTextNode {
  return 'text' in node
}

export function isSpanNode(node: SopNode): node is SopSpanNode {
  return 'nodes' in node
}

export function isTermNode(node: SopNode): node is SopTermNode {
  return 'term' in node
}

export function isNestedListNode(node: SopNode): node is SopNestedListNode {
  return 'list' in node
}

function nodeHasNestedList(node: SopNode): boolean {
  if (isNestedListNode(node)) return true
  if (isSpanNode(node)) return node.nodes.some((child) => nodeHasNestedList(child))
  return false
}

function lineHasNestedList(line: SopLine): boolean {
  return line.nodes.some((node) => nodeHasNestedList(node))
}

/** Whether any renderable line in the document contains a structured nested list. */
export function contentHasNestedLists(content: SopDocument): boolean {
  const lineGroups: SopLine[][] = [
    content.intro ?? [],
    content.pre_game?.description ?? [],
    ...(content.pre_game?.items ?? []).map((item) => item.lines),
  ]
  for (const phase of content.phases) {
    lineGroups.push(phase.description ?? [])
    for (const part of phase.parts) {
      for (const step of part.steps) lineGroups.push(step.lines)
    }
  }

  return lineGroups.some((lines) => lines.some((line) => lineHasNestedList(line)))
}

export function visibleTermRefs(
  node: SopTermNode,
  visibility: SopVisibilityContext,
): SopTermRef[] {
  return node.refs.filter((ref) => isConditionVisible(ref.tags, visibility))
}

export function visibleNestedListLines(
  node: SopNestedListNode,
  visibility: SopVisibilityContext,
): SopLine[] {
  return node.list.filter((line) => lineHasContent(line, visibility))
}

type NodeVisitor<T> = {
  text: (node: SopTextNode) => T
  span: (node: SopSpanNode) => T
  term: (node: SopTermNode) => T
  nestedList: (node: SopNestedListNode) => T
}

function dispatchNode<T>(node: SopNode, visitor: NodeVisitor<T>): T {
  if (isTextNode(node)) return visitor.text(node)
  if (isSpanNode(node)) return visitor.span(node)
  if (isTermNode(node)) return visitor.term(node)
  return visitor.nestedList(node)
}

function isNodeRenderable(
  node: SopNode,
  visibility: SopVisibilityContext,
  allowWhitespaceOnlyText: boolean,
): boolean {
  return dispatchNode(node, {
    text: (textNode) =>
      isConditionVisible(textNode.tags, visibility) &&
      (allowWhitespaceOnlyText || textNode.text.trim().length > 0),
    span: (spanNode) =>
      isConditionVisible(spanNode.tags, visibility) &&
      spanNode.nodes.some((child) =>
        isNodeRenderable(child, visibility, allowWhitespaceOnlyText),
      ),
    term: (termNode) => visibleTermRefs(termNode, visibility).length > 0,
    nestedList: (listNode) =>
      isConditionVisible(listNode.tags, visibility) &&
      visibleNestedListLines(listNode, visibility).length > 0,
  })
}

/**
 * Whether a node produces any rendered content. Text nodes need non-blank
 * text; spans need at least one visible child; terms need at least one visible
 * reference; nested lists need at least one visible item.
 */
export function isNodeVisible(node: SopNode, visibility: SopVisibilityContext): boolean {
  return isNodeRenderable(node, visibility, false)
}

/**
 * Whether a node should be rendered at all. Unlike `isNodeVisible`, visible
 * whitespace counts: a tagged space between two visible fragments belongs to
 * its condition and must survive so punctuation and words do not run together.
 */
export function isNodeDisplayed(node: SopNode, visibility: SopVisibilityContext): boolean {
  return isNodeRenderable(node, visibility, true)
}

/** Searchable text for a line, including rule tokens and nested-list items. */
export function lineText(line: SopLine, visibility: SopVisibilityContext): string {
  return line.nodes.map((node) => nodeText(node, visibility)).join('')
}

function nodeText(node: SopNode, visibility: SopVisibilityContext): string {
  return dispatchNode(node, {
    text: (textNode) =>
      isConditionVisible(textNode.tags, visibility) ? textNode.text : '',
    span: (spanNode) =>
      isConditionVisible(spanNode.tags, visibility)
        ? lineText({ nodes: spanNode.nodes }, visibility)
        : '',
    term: (termNode) => {
      const refs = visibleTermRefs(termNode, visibility)
      if (refs.length === 0) return ''
      return `${termNode.term}${refs.map((ref) => ref.ref).join(', ')}`
    },
    nestedList: (listNode) => {
      if (!isConditionVisible(listNode.tags, visibility)) return ''
      return visibleNestedListLines(listNode, visibility)
        .map((item) => lineText(item, visibility))
        .join(listNode.separator ?? ', ')
    },
  })
}

export function lineHasContent(line: SopLine, visibility: SopVisibilityContext): boolean {
  return line.nodes.some((node) => isNodeVisible(node, visibility))
}

/**
 * Whether a line is visible and contains the search query. Nested-list item
 * text always participates so popup items remain findable.
 */
export function matchesQuery(
  line: SopLine,
  query: string,
  visibility: SopVisibilityContext,
): boolean {
  if (!lineHasContent(line, visibility)) return false
  const normalized = query.trim().toLowerCase()
  if (normalized === '') return true
  return lineText(line, visibility).toLowerCase().includes(normalized)
}

export function filterSopLines(
  lines: readonly SopLine[],
  query: string,
  visibility: SopVisibilityContext,
): SopLine[] {
  return lines.filter((line) => matchesQuery(line, query, visibility))
}

export function filterSopStep(
  step: SopStep,
  query: string,
  visibility: SopVisibilityContext,
): SopStep | null {
  const lines = filterSopLines(step.lines, query, visibility)
  return lines.length > 0 ? { ...step, lines } : null
}

export function filterSopPart(
  part: SopPart,
  query: string,
  visibility: SopVisibilityContext,
): SopPart | null {
  const steps = part.steps
    .map((step) => filterSopStep(step, query, visibility))
    .filter((step): step is SopStep => step !== null)

  return steps.length > 0 ? { ...part, steps } : null
}

export function filterSopPhase(
  phase: SopPhase,
  query: string,
  visibility: SopVisibilityContext,
): SopPhase | null {
  const description = filterSopLines(phase.description ?? [], query, visibility)
  const parts = phase.parts
    .map((part) => filterSopPart(part, query, visibility))
    .filter((part): part is SopPart => part !== null)

  return description.length > 0 || parts.length > 0 ? { ...phase, description, parts } : null
}

export function filterSopPreGame(
  preGame: SopPreGame,
  query: string,
  visibility: SopVisibilityContext,
): SopPreGame | null {
  if (!isConditionVisible(preGame.tags, visibility)) return null

  const description = filterSopLines(preGame.description ?? [], query, visibility)
  const items = (preGame.items ?? [])
    .map((item): SopPreGameItem | null => {
      const lines = filterSopLines(item.lines, query, visibility)
      return lines.length > 0 ? { ...item, lines } : null
    })
    .filter((item): item is SopPreGameItem => item !== null)

  if (description.length === 0 && items.length === 0) return null
  return { ...preGame, description, items }
}
