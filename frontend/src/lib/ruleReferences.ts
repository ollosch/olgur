import type { Module, Rule } from '@/types/domain'

export interface ParsedRuleReference {
  moduleSlug?: string
  number: string
  label?: string
}

/** Module context for resolving a rendered Rule link. */
export interface RuleLinkContext {
  moduleSlug?: string
  /** Owning module id — provides context for bare local-number links. */
  moduleId?: string
}

export type RuleLinkState = 'active' | 'inactive' | 'unavailable' | 'error' | 'ambiguous'
export type RuleLinkStateResolver = (ref: string, context: RuleLinkContext) => RuleLinkState

export type RuleReferenceReason =
  | 'unknown_number'
  | 'unknown_slug'
  | 'reversed_range'
  | 'invalid_range'

/**
 * The case-folded key used for module-local and global Rule-number lookup.
 * Rule numbers keep their authored casing for display and storage.
 */
export function globalRuleNumberKey(number: string): string {
  return number.trim().toLowerCase()
}

/**
 * The lookups a Rule-reference resolution needs. The content store supplies an
 * index over its computed maps; callers never receive those maps themselves.
 * Module Rule-number and global number methods receive an already case-folded key.
 */
export interface RuleReferenceLookup {
  readonly globalRuleNumbers: boolean
  moduleBySlug(slug: string): Module | undefined
  /** The system's single core module, targeted by the reserved `core` qualifier. */
  coreModule(): Module | undefined
  ruleInModule(moduleId: string, numberKey: string): Rule | undefined
  ruleByGlobalNumberKey(key: string): Rule | undefined
  isAmbiguousGlobalNumberKey(key: string): boolean
  isActiveModule(moduleId: string): boolean
  hasRuleLoadFailure(moduleId: string): boolean
  hasReadableRuleLoadFailure(): boolean
  /** The Rule's depth-first document-order index within its Module, or undefined when unplaced. */
  ruleOrderInModule(moduleId: string, ruleId: string): number | undefined
}

/** The resolved endpoints of a range reference; either may be missing. */
export interface RuleReferenceRangeTargets {
  from: Rule | null
  to: Rule | null
}

/**
 * One reference's complete resolution: the target(s) needed for navigation and
 * popups, plus the state and contract classification rendering and validation use.
 */
export interface RuleReferenceResolution {
  state: RuleLinkState
  /** The contract reason for an unresolved or invalid reference, if any. */
  reason: RuleReferenceReason | null
  /** The target of a single reference; null for a range or an unresolved reference. */
  rule: Rule | null
  /** The endpoints of a range reference; null for a single reference. */
  range: RuleReferenceRangeTargets | null
}

interface ParsedRuleEndpoint {
  moduleSlug: string | null
  number: string
}

interface ParsedContractReference {
  moduleSlug: string | null
  number: string
  label: string | null
  range: { from: ParsedRuleEndpoint; to: ParsedRuleEndpoint } | null
}

interface SingleResolution {
  state: RuleLinkState
  reason: RuleReferenceReason | null
  rule: Rule | null
}

function parseEndpointText(text: string): ParsedRuleEndpoint {
  const trimmed = text.trim()
  const colon = trimmed.indexOf(':')
  if (colon === -1) return { moduleSlug: null, number: trimmed }

  const slug = trimmed.slice(0, colon).trim()
  return {
    moduleSlug: slug === '' ? null : slug,
    number: trimmed.slice(colon + 1).trim(),
  }
}

function parseContractReference(input: string): ParsedContractReference {
  let trimmed = input.trim()
  let label: string | null = null
  const hash = trimmed.indexOf('#')

  if (hash !== -1) {
    const rawLabel = trimmed.slice(hash + 1).trim()
    label = rawLabel === '' ? null : rawLabel
    trimmed = trimmed.slice(0, hash).trim()
  }

  let moduleSlug: string | null = null
  let numberRaw = trimmed
  const colon = trimmed.indexOf(':')

  if (colon !== -1) {
    const slug = trimmed.slice(0, colon).trim()
    moduleSlug = slug === '' ? null : slug
    numberRaw = trimmed.slice(colon + 1).trim()
  }

  const dash = numberRaw.indexOf('-')
  if (dash === -1) {
    return { moduleSlug, number: numberRaw, label, range: null }
  }

  const fromRaw = numberRaw.slice(0, dash).trim()
  const toRaw = numberRaw.slice(dash + 1).trim()
  const from = parseEndpointText(fromRaw)
  const to = parseEndpointText(toRaw)
  if (from.moduleSlug === null) from.moduleSlug = moduleSlug
  if (to.moduleSlug === null) to.moduleSlug = moduleSlug

  return {
    moduleSlug,
    number: `${fromRaw}-${toRaw}`,
    label,
    range: { from, to },
  }
}

function formatEndpoint(endpoint: ParsedRuleEndpoint): string {
  return endpoint.moduleSlug === null
    ? endpoint.number
    : `${endpoint.moduleSlug}:${endpoint.number}`
}

function stateFor(rule: Rule, lookup: RuleReferenceLookup): SingleResolution {
  return {
    state: lookup.isActiveModule(rule.module_id) ? 'active' : 'inactive',
    reason: null,
    rule,
  }
}

/**
 * Resolve one endpoint. This is the only place the precedence of qualifier,
 * global number, and owning-Module context is decided.
 */
function resolveEndpoint(
  endpoint: ParsedRuleEndpoint,
  context: RuleLinkContext,
  lookup: RuleReferenceLookup,
): SingleResolution {
  const moduleSlug = endpoint.moduleSlug ?? context.moduleSlug ?? null
  const key = globalRuleNumberKey(endpoint.number)

  if (moduleSlug !== null) {
    const mod = moduleSlug === 'core' ? lookup.coreModule() : lookup.moduleBySlug(moduleSlug)
    if (!mod) return { state: 'unavailable', reason: 'unknown_slug', rule: null }
    const rule = lookup.ruleInModule(mod.id, key) ?? null
    if (rule) return stateFor(rule, lookup)
    return {
      state: lookup.hasRuleLoadFailure(mod.id) ? 'error' : 'unavailable',
      reason: 'unknown_number',
      rule: null,
    }
  }

  if (lookup.globalRuleNumbers) {
    if (lookup.isAmbiguousGlobalNumberKey(key)) {
      return { state: 'ambiguous', reason: null, rule: null }
    }
    const globalRule = lookup.ruleByGlobalNumberKey(key) ?? null
    if (globalRule) return stateFor(globalRule, lookup)
    return {
      state: lookup.hasReadableRuleLoadFailure() ? 'error' : 'unavailable',
      reason: 'unknown_number',
      rule: null,
    }
  }

  const moduleId = context.moduleId
  if (!moduleId) return { state: 'unavailable', reason: 'unknown_slug', rule: null }
  const rule = lookup.ruleInModule(moduleId, key) ?? null
  if (rule) return stateFor(rule, lookup)
  return {
    state: lookup.hasRuleLoadFailure(moduleId) ? 'error' : 'unavailable',
    reason: 'unknown_number',
    rule: null,
  }
}

function target(rule: Rule | null): Rule | null {
  return rule
}

/**
 * Resolve a stored or rendered Rule reference against a lookup index. The
 * returned state is the single source of truth for rendering, navigation, and
 * reference validation; the target(s) are carried alongside it.
 */
export function resolveRuleReference(
  ref: string,
  context: RuleLinkContext,
  lookup: RuleReferenceLookup,
): RuleReferenceResolution {
  const parsed = parseContractReference(ref)

  if (!parsed.range) {
    const single = resolveEndpoint(
      { moduleSlug: parsed.moduleSlug, number: parsed.number },
      context,
      lookup,
    )
    return {
      state: single.state,
      reason: single.reason,
      rule: single.rule,
      range: null,
    }
  }

  const from = resolveEndpoint(parsed.range.from, context, lookup)
  const to = resolveEndpoint(parsed.range.to, context, lookup)
  let state: RuleLinkState
  let reason = from.reason ?? to.reason

  if (from.rule && to.rule) {
    if (from.rule.module_id !== to.rule.module_id) {
      state = 'unavailable'
      reason = 'invalid_range'
    } else {
      const fromOrder = lookup.ruleOrderInModule(from.rule.module_id, from.rule.id)
      const toOrder = lookup.ruleOrderInModule(to.rule.module_id, to.rule.id)

      if (fromOrder === undefined || toOrder === undefined) {
        state = 'unavailable'
        reason = 'invalid_range'
      } else if (fromOrder > toOrder) {
        state = 'unavailable'
        reason = 'reversed_range'
      } else {
        state = from.state === 'inactive' && to.state === 'inactive' ? 'inactive' : 'active'
        reason = null
      }
    }
  } else {
    const states = [from.state, to.state]
    if (states.includes('error')) state = 'error'
    else if (states.includes('unavailable')) state = 'unavailable'
    else if (states.includes('ambiguous')) state = 'ambiguous'
    else state = 'unavailable'
  }

  return {
    state,
    reason,
    rule: null,
    range: { from: target(from.rule), to: target(to.rule) },
  }
}

/**
 * Split an optional `slug:` qualifier and `#label` off a stored rule reference.
 * `#label` is metadata only and is stripped from resolution inputs.
 */
export function parseRuleReference(ref: string): ParsedRuleReference {
  const parsed = parseContractReference(ref)
  return {
    ...(parsed.moduleSlug !== null ? { moduleSlug: parsed.moduleSlug } : {}),
    number: parsed.number,
    ...(parsed.label !== null ? { label: parsed.label } : {}),
  }
}

export interface ParsedRuleRange {
  from: string
  to: string
}

/**
 * Split a range reference into its two endpoints, re-applying a prefix found on
 * the whole range to endpoints that do not carry one. Returns null for a single
 * (non-range) reference.
 */
export function parseRuleRange(range: string): ParsedRuleRange | null {
  const parsed = parseContractReference(range)
  if (!parsed.range) return null
  return { from: formatEndpoint(parsed.range.from), to: formatEndpoint(parsed.range.to) }
}

/**
 * The reader-facing form of a stored reference: module prefixes are stripped
 * from each endpoint. Navigation keeps using the original stored value.
 */
export function displayRuleReference(ref: string): string {
  const range = parseRuleRange(ref)
  if (range) {
    return `${parseRuleReference(range.from).number}-${parseRuleReference(range.to).number}`
  }
  return parseRuleReference(ref).number
}

/**
 * The RuleContent link token for a stored reference. Navigation keeps the
 * stored reference unchanged; the visible label uses the shared reader-facing
 * form (module prefixes stripped) so every surface renders it the same way.
 */
export function ruleReferenceContent(ref: string): string {
  return `{{L:${ref}#${displayRuleReference(ref)}}}`
}

export interface FormatRuleReferenceOptions {
  globalRuleNumbers: boolean
  entryModuleId: string
  module?: Module
}

/**
 * The value stored in `relations.rule_refs`.
 *
 * Global rule-number systems resolve bare numbers system-wide, so they stay
 * bare. Otherwise a rule from another module is qualified with that module's
 * slug; references to the core module use the reserved `core` qualifier, and
 * same-module rules stay bare.
 */
export function formatRuleReference(rule: Rule, opts: FormatRuleReferenceOptions): string {
  if (opts.globalRuleNumbers) return rule.number
  if (rule.module_id !== opts.entryModuleId && opts.module) {
    return `${opts.module.is_core ? 'core' : opts.module.slug}:${rule.number}`
  }
  return rule.number
}
