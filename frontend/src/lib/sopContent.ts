/**
 * Pure Sequence of Play helpers: condition evaluation, visible text, delimiter
 * punctuation, and visible-container filtering. No Vue imports.
 */

import type {
  SopCondition,
  SopDocument,
  SopGroupNode,
  SopLine,
  SopLinksNode,
  SopListDelimiter,
  SopListNode,
  SopNode,
  SopPart,
  SopPhase,
  SopPreGame,
  SopPreGameItem,
  SopRuleNode,
  SopRuleRef,
  SopStep,
  SopTextNode,
} from '@/types/sop'

export interface SopVisibilityContext {
  hiddenTopics: ReadonlySet<string>
  knownTopics: ReadonlySet<string>
}

export const SOP_LINK_SEPARATOR = ', '
export const SOP_LIST_SEPARATOR = '; '

export const SOP_LIST_DELIMITERS: Record<
  SopListDelimiter,
  { readonly open: string; readonly close: string }
> = {
  brace: { open: ' {', close: '}' },
  bracket: { open: ' [', close: ']' },
  parenthesis: { open: ' (', close: ')' },
  none: { open: '', close: '' },
}

/**
 * Build the labeled Rule-link token for one rule reference. Content stores a
 * structured `ref`; the renderer seam still receives the shared token syntax.
 */
export function ruleLinkToken(ref: string): string {
  return `{{L:${ref}#${ref}}}`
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
  return node.type === 'text'
}

export function isGroupNode(node: SopNode): node is SopGroupNode {
  return node.type === 'group'
}

export function isRuleNode(node: SopNode): node is SopRuleNode {
  return node.type === 'rule'
}

export function isLinksNode(node: SopNode): node is SopLinksNode {
  return node.type === 'links'
}

export function isListNode(node: SopNode): node is SopListNode {
  return node.type === 'list'
}

export function linksSeparator(node: SopLinksNode): string {
  return node.separator ?? SOP_LINK_SEPARATOR
}

export function linksLabelSeparator(node: SopLinksNode): string {
  return node.labelSeparator ?? linksSeparator(node)
}

export function linksHasLabel(node: SopLinksNode): boolean {
  return node.label !== undefined && node.label !== ''
}

function nodeHasNestedList(node: SopNode): boolean {
  if (isListNode(node)) return true
  if (isGroupNode(node)) return node.nodes.some((child) => nodeHasNestedList(child))
  return false
}

function lineHasNestedList(line: SopLine): boolean {
  return line.some((node) => nodeHasNestedList(node))
}

/** Whether any renderable line in the document contains a structured list. */
export function contentHasNestedLists(content: SopDocument): boolean {
  const lineGroups: SopLine[][] = [
    content.intro ?? [],
    content.pre_game?.description ?? [],
    ...(content.pre_game?.items ?? []).map((item) => item.lines),
  ]
  for (const phase of content.phases) {
    lineGroups.push(phase.description ?? [])
    for (const step of phase.steps ?? []) lineGroups.push(step.lines)
    for (const part of phase.parts ?? []) {
      for (const step of part.steps) lineGroups.push(step.lines)
    }
  }

  return lineGroups.some((lines) => lines.some((line) => lineHasNestedList(line)))
}

export function visibleLinkRefs(
  node: SopLinksNode,
  visibility: SopVisibilityContext,
): SopRuleRef[] {
  return node.refs.filter((ref) => isConditionVisible(ref.tags, visibility))
}

export function visibleListItems(node: SopListNode, visibility: SopVisibilityContext): SopLine[] {
  return node.items.filter((line) => lineHasContent(line, visibility))
}

type NodeVisitor<T> = {
  text: (node: SopTextNode) => T
  group: (node: SopGroupNode) => T
  rule: (node: SopRuleNode) => T
  links: (node: SopLinksNode) => T
  list: (node: SopListNode) => T
}

function dispatchNode<T>(node: SopNode, visitor: NodeVisitor<T>): T {
  switch (node.type) {
    case 'text':
      return visitor.text(node)
    case 'group':
      return visitor.group(node)
    case 'rule':
      return visitor.rule(node)
    case 'links':
      return visitor.links(node)
    case 'list':
      return visitor.list(node)
  }
}

function isNodeRenderable(
  node: SopNode,
  visibility: SopVisibilityContext,
  allowWhitespaceOnlyText: boolean,
): boolean {
  return dispatchNode(node, {
    text: (textNode) =>
      isConditionVisible(textNode.tags, visibility) &&
      (allowWhitespaceOnlyText || textNode.content.trim().length > 0),
    group: (groupNode) =>
      isConditionVisible(groupNode.tags, visibility) &&
      groupNode.nodes.some((child) => isNodeRenderable(child, visibility, allowWhitespaceOnlyText)),
    rule: (ruleNode) =>
      isConditionVisible(ruleNode.tags, visibility) && ruleNode.ref.trim().length > 0,
    links: (linksNode) =>
      isConditionVisible(linksNode.tags, visibility) &&
      visibleLinkRefs(linksNode, visibility).length > 0,
    list: (listNode) =>
      isConditionVisible(listNode.tags, visibility) &&
      visibleListItems(listNode, visibility).length > 0,
  })
}

/**
 * Whether a node produces any rendered content. Text nodes need non-blank
 * content; groups need at least one visible child; rules need a reference;
 * link groups need at least one visible reference; lists need at least one
 * visible item.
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

/** Searchable text for a line, including rule references, link groups, and lists. */
export function lineText(line: SopLine, visibility: SopVisibilityContext): string {
  return line.map((node) => nodeText(node, visibility)).join('')
}

function nodeText(node: SopNode, visibility: SopVisibilityContext): string {
  return dispatchNode(node, {
    text: (textNode) => (isConditionVisible(textNode.tags, visibility) ? textNode.content : ''),
    group: (groupNode) =>
      isConditionVisible(groupNode.tags, visibility) ? lineText(groupNode.nodes, visibility) : '',
    rule: (ruleNode) => {
      if (!isConditionVisible(ruleNode.tags, visibility)) return ''
      return ruleNode.ref.trim().length > 0 ? ruleNode.ref : ''
    },
    links: (linksNode) => {
      if (!isConditionVisible(linksNode.tags, visibility)) return ''
      const refs = visibleLinkRefs(linksNode, visibility)
      if (refs.length === 0) return ''
      const refText = refs.map((ref) => ref.ref).join(linksSeparator(linksNode))
      return linksHasLabel(linksNode)
        ? `${linksNode.label}${linksLabelSeparator(linksNode)}${refText}`
        : refText
    },
    list: (listNode) => {
      if (!isConditionVisible(listNode.tags, visibility)) return ''
      return visibleListItems(listNode, visibility)
        .map((item) => lineText(item, visibility))
        .join(SOP_LIST_SEPARATOR)
    },
  })
}

export function lineHasContent(line: SopLine, visibility: SopVisibilityContext): boolean {
  return line.some((node) => isNodeVisible(node, visibility))
}

/**
 * Whether a line is visible and contains the search query. List item text
 * always participates so popup items remain findable.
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
  const { steps: phaseSteps, parts: phaseParts, ...base } = phase
  const steps =
    phaseSteps
      ?.map((step) => filterSopStep(step, query, visibility))
      .filter((step): step is SopStep => step !== null) ?? undefined
  const parts =
    phaseParts
      ?.map((part) => filterSopPart(part, query, visibility))
      .filter((part): part is SopPart => part !== null) ?? undefined

  if (description.length === 0 && (steps?.length ?? 0) === 0 && (parts?.length ?? 0) === 0) {
    return null
  }

  if (steps !== undefined) return { ...base, description, steps }
  if (parts !== undefined) return { ...base, description, parts }
  return { ...base, description }
}

export function sopPhaseKey(index: number): string {
  return `phase:${index}`
}

export interface FilteredSopPhase {
  key: string
  phase: SopPhase
}

/**
 * Filter phases while keeping each phase's source-position key, so hiding an
 * earlier phase never changes the identity of a later one.
 */
export function filterSopPhases(
  phases: readonly SopPhase[],
  query: string,
  visibility: SopVisibilityContext,
): FilteredSopPhase[] {
  return phases.flatMap((phase, index) => {
    const filtered = filterSopPhase(phase, query, visibility)
    return filtered === null ? [] : [{ key: sopPhaseKey(index), phase: filtered }]
  })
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
