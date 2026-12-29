import { describe, it, expect } from 'vitest'
import {
  globalRuleNumberKey,
  resolveRuleReference,
  type RuleReferenceLookup,
} from '@/lib/ruleReferences'
import { buildRuleTree } from '@/lib/ruleTree'
import type { Module, Rule } from '@/types/domain'

function makeModule(id: string, slug = id, isCore = false): Module {
  return {
    id,
    system_id: 'sys1',
    slug,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: isCore,
    sort_order: 0,
    draft_revision: 0,
    permissions: {
      'module.update': false,
      'module.delete': false,
      'content.view_draft': true,
      'content.view_released': false,
      'content.edit': false,
      'content.proofread': false,
      'version.publish': false,
      'version.amend_latest': false,
      'subscription.manage': false,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeRule(moduleId: string, number: string, overrides: Partial<Rule> = {}): Rule {
  return {
    id: `${moduleId}-${number}`,
    module_id: moduleId,
    number,
    title: `Rule ${number}`,
    content: '',
    sort_order: 0,
    parent_id: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

interface LookupSeed {
  globalRuleNumbers?: boolean
  modules?: Module[]
  activeModuleIds?: string[]
  rules?: Rule[]
  failedModuleIds?: string[]
  readableRuleFailure?: boolean
}

/**
 * An independent in-memory index with the same contract the content store
 * exposes. It is deliberately simple so the resolver's precedence is what the
 * tests exercise.
 */
function makeLookup(seed: LookupSeed): RuleReferenceLookup {
  const modules = seed.modules ?? [makeModule('core'), makeModule('exp')]
  const rules = seed.rules ?? []
  const active = new Set(seed.activeModuleIds ?? modules.map((module) => module.id))
  const failed = new Set(seed.failedModuleIds ?? [])

  const moduleBySlug = new Map(modules.map((module) => [module.slug, module]))
  const coreModule =
    modules.find((module) => module.is_core) ?? modules.find((module) => module.slug === 'core')
  const ruleInModule = new Map<string, Map<string, Rule>>()
  const rulesByModule: Record<string, Rule[]> = {}
  const globalCounts = new Map<string, number>()
  for (const rule of rules) {
    const inner = ruleInModule.get(rule.module_id) ?? new Map<string, Rule>()
    inner.set(globalRuleNumberKey(rule.number), rule)
    ruleInModule.set(rule.module_id, inner)
    ;(rulesByModule[rule.module_id] ??= []).push(rule)
    const key = globalRuleNumberKey(rule.number)
    globalCounts.set(key, (globalCounts.get(key) ?? 0) + 1)
  }

  const uniqueGlobal = new Map<string, Rule>()
  for (const rule of rules) {
    const key = globalRuleNumberKey(rule.number)
    if (globalCounts.get(key) === 1) uniqueGlobal.set(key, rule)
  }

  const tree = buildRuleTree(rulesByModule)
  const orderByModule = new Map<string, Map<string, number>>()
  for (const [moduleId, moduleRules] of tree.flattenedRulesByModule) {
    const order = new Map<string, number>()
    moduleRules.forEach((rule, index) => order.set(rule.id, index))
    orderByModule.set(moduleId, order)
  }

  return {
    globalRuleNumbers: seed.globalRuleNumbers ?? false,
    moduleBySlug: (slug) => moduleBySlug.get(slug),
    coreModule: () => coreModule,
    ruleInModule: (moduleId, numberKey) => ruleInModule.get(moduleId)?.get(numberKey),
    ruleByGlobalNumberKey: (key) => uniqueGlobal.get(key),
    isAmbiguousGlobalNumberKey: (key) => (globalCounts.get(key) ?? 0) > 1,
    isActiveModule: (moduleId) => active.has(moduleId),
    hasRuleLoadFailure: (moduleId) => failed.has(moduleId),
    hasReadableRuleLoadFailure: () => seed.readableRuleFailure ?? false,
    ruleOrderInModule: (moduleId, ruleId) => orderByModule.get(moduleId)?.get(ruleId),
  }
}

describe('resolveRuleReference', () => {
  it('resolves an explicitly qualified reference in the named Module', () => {
    const exp = makeModule('exp')
    const rule = makeRule('exp', 'E.1')
    const lookup = makeLookup({ modules: [makeModule('core'), exp], rules: [rule] })

    const resolution = resolveRuleReference('exp:E.1', {}, lookup)

    expect(resolution.state).toBe('active')
    expect(resolution.rule).toBe(rule)
    expect(resolution.range).toBeNull()
  })

  it('lets a qualifier on the reference override the link context', () => {
    const exp = makeModule('exp')
    const expRule = makeRule('exp', 'E.1')
    const coreRule = makeRule('core', 'E.1')
    const lookup = makeLookup({
      modules: [makeModule('core'), exp],
      rules: [expRule, coreRule],
    })

    expect(resolveRuleReference('exp:E.1', { moduleSlug: 'core' }, lookup).rule).toBe(expRule)
    expect(resolveRuleReference('exp:E.1', { moduleId: 'core' }, lookup).rule).toBe(expRule)
  })

  it('resolves the core qualifier to the core module even when its slug differs', () => {
    const coreRule = makeRule('bcs', '1.1')
    const lookup = makeLookup({
      modules: [makeModule('bcs', 'bcs', true), makeModule('arracourt')],
      rules: [coreRule],
    })

    const resolution = resolveRuleReference('core:1.1', { moduleId: 'arracourt' }, lookup)

    expect(resolution.state).toBe('active')
    expect(resolution.rule).toBe(coreRule)
  })

  it('resolves core to the core module over a non-core module slugged core', () => {
    const coreRule = makeRule('bcs', '1.1')
    const otherRule = makeRule('core', '9.9')
    const lookup = makeLookup({
      modules: [makeModule('core'), makeModule('bcs', 'bcs', true)],
      rules: [coreRule, otherRule],
    })

    expect(resolveRuleReference('core:1.1', {}, lookup).rule).toBe(coreRule)
    expect(resolveRuleReference('core:9.9', {}, lookup).state).toBe('unavailable')
  })

  it('uses the context slug when the reference has no qualifier', () => {
    const exp = makeModule('exp')
    const expRule = makeRule('exp', 'E.1')
    const lookup = makeLookup({
      modules: [makeModule('core'), exp],
      activeModuleIds: ['core'],
      rules: [expRule],
    })

    const resolution = resolveRuleReference('E.1', { moduleSlug: 'exp' }, lookup)

    expect(resolution.state).toBe('inactive')
    expect(resolution.rule).toBe(expRule)
  })

  it('lets a link-context slug take precedence over the global index', () => {
    const coreRule = makeRule('core', '1.2')
    const lookup = makeLookup({
      globalRuleNumbers: true,
      modules: [makeModule('core'), makeModule('exp')],
      rules: [coreRule, makeRule('exp', '2.1')],
    })

    expect(resolveRuleReference('1.2', { moduleSlug: 'core' }, lookup).rule).toBe(coreRule)
    expect(resolveRuleReference('1.2', { moduleSlug: 'exp' }, lookup)).toEqual({
      state: 'unavailable',
      reason: 'unknown_number',
      rule: null,
      range: null,
    })
  })

  it('resolves a bare number in the owning Module when numbers are not global', () => {
    const coreRule = makeRule('core', '1.2')
    const expRule = makeRule('exp', '1.2')
    const lookup = makeLookup({
      modules: [makeModule('core'), makeModule('exp')],
      rules: [coreRule, expRule],
    })

    expect(resolveRuleReference('1.2', { moduleId: 'core' }, lookup).rule).toBe(coreRule)
    expect(resolveRuleReference('1.2', { moduleId: 'exp' }, lookup).rule).toBe(expRule)
  })

  it('does not resolve a bare number without an owning Module', () => {
    const lookup = makeLookup({ rules: [makeRule('core', '1.2')] })

    expect(resolveRuleReference('1.2', {}, lookup)).toEqual({
      state: 'unavailable',
      reason: 'unknown_slug',
      rule: null,
      range: null,
    })
  })

  it('reports a missing Module or entry as unavailable', () => {
    const lookup = makeLookup({ modules: [makeModule('core')], rules: [makeRule('core', '1.2')] })

    expect(resolveRuleReference('missing:1.2', {}, lookup).state).toBe('unavailable')
    expect(resolveRuleReference('core:9.9', {}, lookup).state).toBe('unavailable')
  })

  it('reports a resolved Rule in an unselected Module as inactive', () => {
    const lookup = makeLookup({
      modules: [makeModule('core'), makeModule('exp')],
      activeModuleIds: ['core'],
      rules: [makeRule('exp', 'E.1')],
    })

    expect(resolveRuleReference('exp:E.1', {}, lookup).state).toBe('inactive')
  })

  it('resolves bare numbers system-wide when Rule numbers are global', () => {
    const expRule = makeRule('exp', 'O.5.1')
    const lookup = makeLookup({
      globalRuleNumbers: true,
      modules: [makeModule('core'), makeModule('exp')],
      rules: [expRule],
    })

    const resolution = resolveRuleReference('O.5.1', { moduleId: 'core' }, lookup)

    expect(resolution.state).toBe('active')
    expect(resolution.rule).toBe(expRule)
  })

  it('matches global Rule numbers case-insensitively', () => {
    const rule = makeRule('core', 'A.1')
    const lookup = makeLookup({ globalRuleNumbers: true, rules: [rule] })

    expect(resolveRuleReference('a.1', {}, lookup).rule).toBe(rule)
    expect(resolveRuleReference('A.1', {}, lookup).rule).toBe(rule)
  })

  it('matches Module-local Rule numbers case-insensitively', () => {
    const coreRule = makeRule('core', 'A.1')
    const expRule = makeRule('exp', 'a.1')
    const lookup = makeLookup({
      modules: [makeModule('core'), makeModule('exp')],
      rules: [coreRule, expRule],
    })

    expect(resolveRuleReference('A.1', { moduleId: 'core' }, lookup).rule).toBe(coreRule)
    expect(resolveRuleReference('a.1', { moduleId: 'core' }, lookup).rule).toBe(coreRule)
    expect(resolveRuleReference('a.1', { moduleId: 'exp' }, lookup).rule).toBe(expRule)
    expect(resolveRuleReference('A.1', { moduleId: 'exp' }, lookup).rule).toBe(expRule)
  })

  it('marks a global number claimed by case variants as ambiguous', () => {
    const lookup = makeLookup({
      globalRuleNumbers: true,
      modules: [makeModule('core'), makeModule('exp')],
      rules: [makeRule('core', 'A.1'), makeRule('exp', 'a.1')],
    })

    expect(resolveRuleReference('A.1', {}, lookup)).toEqual({
      state: 'ambiguous',
      reason: null,
      rule: null,
      range: null,
    })
    expect(resolveRuleReference('a.1', {}, lookup).state).toBe('ambiguous')
  })

  it('lets an explicit qualifier resolve one target of an ambiguous global number', () => {
    const coreRule = makeRule('core', 'A.1')
    const expRule = makeRule('exp', 'a.1')
    const lookup = makeLookup({
      globalRuleNumbers: true,
      modules: [makeModule('core'), makeModule('exp')],
      rules: [coreRule, expRule],
    })

    expect(resolveRuleReference('core:A.1', {}, lookup).rule).toBe(coreRule)
    expect(resolveRuleReference('exp:a.1', {}, lookup).rule).toBe(expRule)
  })

  it('reports a load failure instead of absence for a qualified reference', () => {
    const lookup = makeLookup({
      modules: [makeModule('exp')],
      failedModuleIds: ['exp'],
    })

    expect(resolveRuleReference('exp:E.1', {}, lookup).state).toBe('error')
  })

  it('reports a load failure instead of absence in the owning Module', () => {
    const lookup = makeLookup({
      modules: [makeModule('core')],
      failedModuleIds: ['core'],
    })

    expect(resolveRuleReference('E.1', { moduleId: 'core' }, lookup).state).toBe('error')
  })

  it('reports a readable load failure for an unresolved global number', () => {
    const lookup = makeLookup({
      globalRuleNumbers: true,
      modules: [makeModule('core')],
      readableRuleFailure: true,
    })

    expect(resolveRuleReference('O.5.1', {}, lookup).state).toBe('error')
  })

  it('keeps absence distinct from a load failure in other Modules', () => {
    const lookup = makeLookup({
      globalRuleNumbers: true,
      modules: [makeModule('core')],
    })

    expect(resolveRuleReference('O.5.1', {}, lookup).state).toBe('unavailable')
  })

  it('keeps a resolved target when another load failed', () => {
    const rule = makeRule('core', '1.1')
    const lookup = makeLookup({
      modules: [makeModule('core')],
      rules: [rule],
      failedModuleIds: ['core'],
    })

    expect(resolveRuleReference('1.1', { moduleId: 'core' }, lookup)).toEqual({
      state: 'active',
      reason: null,
      rule,
      range: null,
    })
  })

  it('does not report an error for an unknown Module even when content failed', () => {
    const lookup = makeLookup({
      modules: [makeModule('core')],
      failedModuleIds: ['core'],
    })

    expect(resolveRuleReference('missing:1.1', {}, lookup).state).toBe('unavailable')
  })

  it('resolves both endpoints of a range and carries them as targets', () => {
    const from = makeRule('core', '1.1')
    const to = makeRule('core', '1.3')
    const lookup = makeLookup({ modules: [makeModule('core')], rules: [from, to] })

    const resolution = resolveRuleReference('1.1-1.3', { moduleId: 'core' }, lookup)

    expect(resolution.state).toBe('active')
    expect(resolution.rule).toBeNull()
    expect(resolution.range).toEqual({ from, to })
  })

  it('reports a range as inactive only when every endpoint is inactive', () => {
    const from = makeRule('exp', 'E.1')
    const to = makeRule('exp', 'E.2')
    const lookup = makeLookup({
      modules: [makeModule('core'), makeModule('exp')],
      activeModuleIds: ['core'],
      rules: [from, to],
    })

    expect(resolveRuleReference('E.1-E.2', { moduleId: 'exp' }, lookup).state).toBe('inactive')
  })

  it('makes a cross-Module range unavailable but still carries both targets', () => {
    const from = makeRule('core', '1.1')
    const to = makeRule('exp', 'E.1')
    const lookup = makeLookup({
      modules: [makeModule('core'), makeModule('exp')],
      rules: [from, to],
    })

    const resolution = resolveRuleReference('core:1.1-exp:E.1', {}, lookup)

    expect(resolution.state).toBe('unavailable')
    expect(resolution.reason).toBe('invalid_range')
    expect(resolution.range).toEqual({ from, to })
  })

  it('makes a reversed same-Module range unavailable with a reversed reason', () => {
    const from = makeRule('core', '1.2', { sort_order: 1 })
    const to = makeRule('core', '1.1', { sort_order: 0 })
    const lookup = makeLookup({ modules: [makeModule('core')], rules: [from, to] })

    const resolution = resolveRuleReference('1.2-1.1', { moduleId: 'core' }, lookup)

    expect(resolution.state).toBe('unavailable')
    expect(resolution.reason).toBe('reversed_range')
    expect(resolution.range).toEqual({ from, to })
  })

  it('makes a range with an orphan endpoint invalid because order cannot be established', () => {
    const from = makeRule('core', '1.1', { sort_order: 0 })
    const orphan = makeRule('core', '1.9', { parent_id: 'missing-parent' })
    const lookup = makeLookup({ modules: [makeModule('core')], rules: [from, orphan] })

    const resolution = resolveRuleReference('1.1-1.9', { moduleId: 'core' }, lookup)

    expect(resolution.state).toBe('unavailable')
    expect(resolution.reason).toBe('invalid_range')
    expect(resolution.range).toEqual({ from, to: orphan })
  })

  it('trims, folds case, and strips labels before resolving', () => {
    const rule = makeRule('core', 'A.1')
    const lookup = makeLookup({ modules: [makeModule('core')], rules: [rule] })

    expect(resolveRuleReference('  core : a.1 #Label ', {}, lookup)).toEqual({
      state: 'active',
      reason: null,
      rule,
      range: null,
    })
  })

  it('makes a range with one missing endpoint unavailable', () => {
    const from = makeRule('core', '1.1')
    const lookup = makeLookup({ modules: [makeModule('core')], rules: [from] })

    const resolution = resolveRuleReference('core:1.1-core:9.9', {}, lookup)

    expect(resolution.state).toBe('unavailable')
    expect(resolution.range).toEqual({ from, to: null })
  })

  it('lets error outrank unavailable and ambiguous across a range', () => {
    const ambiguousLookup = makeLookup({
      globalRuleNumbers: true,
      modules: [makeModule('core'), makeModule('exp')],
      rules: [makeRule('core', 'A.1'), makeRule('exp', 'a.1')],
      readableRuleFailure: true,
    })

    expect(resolveRuleReference('A.1-9.9', {}, ambiguousLookup).state).toBe('error')

    const unavailableBeatAmbiguous = makeLookup({
      globalRuleNumbers: true,
      modules: [makeModule('core'), makeModule('exp')],
      rules: [makeRule('core', 'A.1'), makeRule('exp', 'a.1')],
    })

    expect(resolveRuleReference('A.1-9.9', {}, unavailableBeatAmbiguous).state).toBe('unavailable')
  })

  it('lets error outrank an unavailable endpoint', () => {
    const lookup = makeLookup({
      modules: [makeModule('exp')],
      failedModuleIds: ['exp'],
    })

    expect(resolveRuleReference('exp:E.1-missing:E.2', {}, lookup).state).toBe('error')
  })

  it('resolves global-number range endpoints in the same Module', () => {
    const from = makeRule('core', 'A.1')
    const to = makeRule('core', 'A.2')
    const lookup = makeLookup({
      globalRuleNumbers: true,
      modules: [makeModule('core')],
      activeModuleIds: ['core'],
      rules: [from, to],
    })

    const resolution = resolveRuleReference('A.1-A.2', {}, lookup)

    expect(resolution.state).toBe('active')
    expect(resolution.range).toEqual({ from, to })
  })

  it('makes a global-number range across Modules unavailable', () => {
    const from = makeRule('core', 'A.1')
    const to = makeRule('exp', 'A.2')
    const lookup = makeLookup({
      globalRuleNumbers: true,
      modules: [makeModule('core'), makeModule('exp')],
      rules: [from, to],
    })

    expect(resolveRuleReference('A.1-A.2', {}, lookup).state).toBe('unavailable')
  })
})
