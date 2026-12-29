import type { Module, Rule } from '@/types/domain'

export interface ParsedRuleReference {
  moduleSlug?: string
  number: string
}

/** Module context for resolving a rendered Rule link. */
export interface RuleLinkContext {
  moduleSlug?: string
  /** Owning module id — provides context for bare local-number links. */
  moduleId?: string
}

export type RuleLinkState = 'active' | 'inactive' | 'unavailable' | 'error' | 'ambiguous'
export type RuleLinkStateResolver = (ref: string, context: RuleLinkContext) => RuleLinkState

/**
 * The case-folded key used for global Rule numbers. MariaDB's
 * utf8mb4_unicode_ci treats case variants as equal; this mirrors the part of
 * that behaviour we can reproduce reliably in the browser. It does not promise
 * full accent-insensitive collation equivalence.
 */
export function globalRuleNumberKey(number: string): string {
  return number.toLowerCase()
}

/**
 * The lookups a Rule-reference resolution needs. The content store supplies an
 * index over its computed maps; callers never receive those maps themselves.
 * Global number methods receive an already case-folded key.
 */
export interface RuleReferenceLookup {
  readonly globalRuleNumbers: boolean
  moduleBySlug(slug: string): Module | undefined
  /** The system's single core module, targeted by the reserved `core` qualifier. */
  coreModule(): Module | undefined
  ruleInModule(moduleId: string, number: string): Rule | undefined
  ruleByGlobalNumberKey(key: string): Rule | undefined
  isAmbiguousGlobalNumberKey(key: string): boolean
  isActiveModule(moduleId: string): boolean
  hasRuleLoadFailure(moduleId: string): boolean
  hasReadableRuleLoadFailure(): boolean
}

/** The resolved endpoints of a range reference; either may be missing. */
export interface RuleReferenceRangeTargets {
  from: Rule | null
  to: Rule | null
}

/**
 * One reference's complete resolution: the target(s) needed for navigation and
 * popups, plus the state rendering and validation classify it by.
 */
export interface RuleReferenceResolution {
  state: RuleLinkState
  /** The target of a single reference; null for a range or an unresolved reference. */
  rule: Rule | null
  /** The endpoints of a range reference; null for a single reference. */
  range: RuleReferenceRangeTargets | null
}

interface SingleResolution {
  state: RuleLinkState
  rule: Rule | null
}

function stateFor(rule: Rule, lookup: RuleReferenceLookup): SingleResolution {
  return {
    state: lookup.isActiveModule(rule.module_id) ? 'active' : 'inactive',
    rule,
  }
}

/**
 * Resolve one single reference. This is the only place the precedence of
 * qualifier, global number, and owning-Module context is decided.
 */
function resolveSingle(
  ref: string,
  context: RuleLinkContext,
  lookup: RuleReferenceLookup,
): SingleResolution {
  const parsed = parseRuleReference(ref)
  const moduleSlug = parsed.moduleSlug ?? context.moduleSlug

  if (moduleSlug) {
    const mod = moduleSlug === 'core' ? lookup.coreModule() : lookup.moduleBySlug(moduleSlug)
    if (!mod) return { state: 'unavailable', rule: null }
    const rule = lookup.ruleInModule(mod.id, parsed.number) ?? null
    if (rule) return stateFor(rule, lookup)
    return { state: lookup.hasRuleLoadFailure(mod.id) ? 'error' : 'unavailable', rule: null }
  }

  const key = globalRuleNumberKey(parsed.number)
  if (lookup.globalRuleNumbers) {
    if (lookup.isAmbiguousGlobalNumberKey(key)) return { state: 'ambiguous', rule: null }
    const globalRule = lookup.ruleByGlobalNumberKey(key) ?? null
    if (globalRule) return stateFor(globalRule, lookup)
    return {
      state: lookup.hasReadableRuleLoadFailure() ? 'error' : 'unavailable',
      rule: null,
    }
  }

  const moduleId = context.moduleId
  if (!moduleId) return { state: 'unavailable', rule: null }
  const rule = lookup.ruleInModule(moduleId, parsed.number) ?? null
  if (rule) return stateFor(rule, lookup)
  return { state: lookup.hasRuleLoadFailure(moduleId) ? 'error' : 'unavailable', rule: null }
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
  const range = parseRuleRange(ref)
  if (!range) {
    const single = resolveSingle(ref, context, lookup)
    return { state: single.state, rule: single.rule, range: null }
  }

  const from = resolveSingle(range.from, context, lookup)
  const to = resolveSingle(range.to, context, lookup)
  const states = [from.state, to.state]

  let state: RuleLinkState
  if (states.includes('error')) state = 'error'
  else if (states.includes('unavailable')) state = 'unavailable'
  else if (states.includes('ambiguous')) state = 'ambiguous'
  else if (!from.rule || !to.rule || from.rule.module_id !== to.rule.module_id)
    state = 'unavailable'
  else state = states.every((endpoint) => endpoint === 'inactive') ? 'inactive' : 'active'

  return { state, rule: null, range: { from: from.rule, to: to.rule } }
}

/**
 * Split an optional `slug:` prefix off a stored rule reference.
 *
 * Stored refs are bare (`1.2`) or module-qualified (`o:O.5.1`) on systems whose
 * rule numbers are not global. Rule numbers themselves never contain a colon.
 */
export function parseRuleReference(ref: string): ParsedRuleReference {
  const trimmed = ref.trim()
  const colon = trimmed.indexOf(':')
  if (colon <= 0) return { number: trimmed }
  return {
    moduleSlug: trimmed.slice(0, colon),
    number: trimmed.slice(colon + 1).trim(),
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
  const parsed = parseRuleReference(range)
  const separator = parsed.number.indexOf('-')
  if (separator === -1) return null

  let from = parsed.number.slice(0, separator).trim()
  let to = parsed.number.slice(separator + 1).trim()

  if (parsed.moduleSlug) {
    if (!from.includes(':')) from = `${parsed.moduleSlug}:${from}`
    if (!to.includes(':')) to = `${parsed.moduleSlug}:${to}`
  }

  return { from, to }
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
