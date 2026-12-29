import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  globalRuleNumberKey,
  parseRuleRange,
  parseRuleReference,
  resolveRuleReference,
  type RuleReferenceLookup,
} from '@/lib/ruleReferences'
import { buildRuleTree } from '@/lib/ruleTree'
import type { Module, Rule } from '@/types/domain'

interface FixtureRule {
  id: string
  number: string
  parent_id: string | null
  sort_order: number
}

interface FixtureModule {
  id: string
  slug: string
  is_core: boolean
  active: boolean
  load_failed: boolean
  readable: boolean
  rules: FixtureRule[]
}

interface FixtureSystem {
  global_rule_numbers: boolean
  modules: FixtureModule[]
}

interface FixtureContext {
  module_id?: string
  module_slug?: string
}

interface FixtureResolution {
  state: string
  reason: string | null
  rule: { module_id: string; number: string } | null
  range: { from: { module_id: string; number: string } | null; to: { module_id: string; number: string } | null } | null
}

interface ContractFixture {
  ignored_chapters: string[]
  parse: Array<{
    name: string
    input: string
    slug: string | null
    number: string
    label: string | null
    range: { from: string; to: string } | null
  }>
  number_keys: Array<{ input: string; key: string }>
  systems: Record<string, FixtureSystem>
  resolve: Array<{
    name: string
    system: string
    reference: string
    context: FixtureContext
    expected: FixtureResolution
  }>
  lint: Array<{
    name: string
    system: string
    reference: string
    context: FixtureContext
    ignored: boolean
    reason: string | null
  }>
}

const repoRoot = resolve(__dirname, '../../..')
const fixture = JSON.parse(
  readFileSync(resolve(repoRoot, 'backend/tests/fixtures/rule-reference-contract.json'), 'utf8'),
) as ContractFixture

function makeModule(id: string, slug: string, isCore: boolean): Module {
  return {
    id,
    system_id: 'sys1',
    slug,
    name: `Module ${slug}`,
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

function makeRule(moduleId: string, rule: FixtureRule): Rule {
  return {
    id: rule.id,
    module_id: moduleId,
    number: rule.number,
    title: `Rule ${rule.number}`,
    content: '',
    sort_order: rule.sort_order,
    parent_id: rule.parent_id,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeLookup(system: FixtureSystem): RuleReferenceLookup {
  const modules = system.modules.map((module) =>
    makeModule(module.id, module.slug, module.is_core),
  )
  const rulesByModule: Record<string, Rule[]> = {}
  const allRules: Rule[] = []
  for (const module of system.modules) {
    const rules = module.rules.map((rule) => makeRule(module.id, rule))
    rulesByModule[module.id] = rules
    allRules.push(...rules)
  }

  const moduleBySlug = new Map(modules.map((module) => [module.slug, module]))
  const coreModule = modules.find((module) => module.is_core)
  const active = new Set(
    system.modules.filter((module) => module.active).map((module) => module.id),
  )
  const failed = new Set(
    system.modules.filter((module) => module.load_failed).map((module) => module.id),
  )
  const readableRuleFailure = system.modules.some(
    (module) => module.readable && module.load_failed,
  )

  const moduleRules = new Map<string, Map<string, Rule>>()
  const globalCounts = new Map<string, number>()
  for (const rule of allRules) {
    const inner = moduleRules.get(rule.module_id) ?? new Map<string, Rule>()
    inner.set(globalRuleNumberKey(rule.number), rule)
    moduleRules.set(rule.module_id, inner)
    const key = globalRuleNumberKey(rule.number)
    globalCounts.set(key, (globalCounts.get(key) ?? 0) + 1)
  }

  const uniqueGlobal = new Map<string, Rule>()
  for (const rule of allRules) {
    const key = globalRuleNumberKey(rule.number)
    if (globalCounts.get(key) === 1) uniqueGlobal.set(key, rule)
  }

  const tree = buildRuleTree(rulesByModule)
  const orderByModule = new Map<string, Map<string, number>>()
  for (const [moduleId, rules] of tree.flattenedRulesByModule) {
    const order = new Map<string, number>()
    rules.forEach((rule, index) => order.set(rule.id, index))
    orderByModule.set(moduleId, order)
  }

  return {
    globalRuleNumbers: system.global_rule_numbers,
    moduleBySlug: (slug) => moduleBySlug.get(slug),
    coreModule: () => coreModule,
    ruleInModule: (moduleId, numberKey) => moduleRules.get(moduleId)?.get(numberKey),
    ruleByGlobalNumberKey: (key) => uniqueGlobal.get(key),
    isAmbiguousGlobalNumberKey: (key) => (globalCounts.get(key) ?? 0) > 1,
    isActiveModule: (moduleId) => active.has(moduleId),
    hasRuleLoadFailure: (moduleId) => failed.has(moduleId),
    hasReadableRuleLoadFailure: () => readableRuleFailure,
    ruleOrderInModule: (moduleId, ruleId) => orderByModule.get(moduleId)?.get(ruleId),
  }
}

function contextFromFixture(context: FixtureContext): { moduleId?: string; moduleSlug?: string } {
  return {
    ...(context.module_id !== undefined ? { moduleId: context.module_id } : {}),
    ...(context.module_slug !== undefined ? { moduleSlug: context.module_slug } : {}),
  }
}

function target(rule: Rule | null): { module_id: string; number: string } | null {
  return rule ? { module_id: rule.module_id, number: rule.number } : null
}

describe('shared rule-reference contract fixture', () => {
  it('parses and normalizes every shared contract vector', () => {
    for (const vector of fixture.parse) {
      const parsed = parseRuleReference(vector.input)
      expect({
        slug: parsed.moduleSlug ?? null,
        number: parsed.number,
        label: parsed.label ?? null,
        range: parseRuleRange(vector.input),
      }).toEqual({
        slug: vector.slug,
        number: vector.number,
        label: vector.label,
        range: vector.range,
      })
    }
  })

  it('normalizes Rule numbers with shared case folding vectors', () => {
    for (const vector of fixture.number_keys) {
      expect(globalRuleNumberKey(vector.input)).toBe(vector.key)
    }
  })

  it('resolves every shared contract resolution vector', () => {
    const lookups = new Map<string, RuleReferenceLookup>()
    for (const vector of fixture.resolve) {
      let lookup = lookups.get(vector.system)
      if (!lookup) {
        lookup = makeLookup(fixture.systems[vector.system]!)
        lookups.set(vector.system, lookup)
      }

      const resolution = resolveRuleReference(
        vector.reference,
        contextFromFixture(vector.context),
        lookup,
      )
      expect({
        state: resolution.state,
        reason: resolution.reason,
        rule: target(resolution.rule),
        range: resolution.range
          ? { from: target(resolution.range.from), to: target(resolution.range.to) }
          : null,
      }).toEqual(vector.expected)
    }
  })

  it('classifies every shared contract lint vector', () => {
    const lookups = new Map<string, RuleReferenceLookup>()
    const outcomes = fixture.lint.map((vector) => {
      let lookup = lookups.get(vector.system)
      if (!lookup) {
        lookup = makeLookup(fixture.systems[vector.system]!)
        lookups.set(vector.system, lookup)
      }

      const range = parseRuleRange(vector.reference)
      const from = range
        ? parseRuleReference(range.from).number
        : parseRuleReference(vector.reference).number
      const chapter = from.trim().charAt(0).toUpperCase()

      return {
        vector,
        ignoredByChapter: fixture.ignored_chapters.includes(chapter),
        resolution: resolveRuleReference(
          vector.reference,
          contextFromFixture(vector.context),
          lookup,
        ),
      }
    })

    for (const { vector, ignoredByChapter } of outcomes) {
      expect(ignoredByChapter).toBe(vector.ignored)
    }

    const ignoredOutcomes = outcomes.filter(({ vector }) => vector.ignored)
    const reportedOutcomes = outcomes.filter(({ vector }) => !vector.ignored)

    expect(ignoredOutcomes.length).toBeGreaterThan(0)
    expect(ignoredOutcomes.every(({ ignoredByChapter }) => ignoredByChapter)).toBe(true)
    expect(ignoredOutcomes.every(({ vector }) => vector.reason === null)).toBe(true)
    // Ignored-chapter suppression is meaningful only if it hides a real resolution failure.
    expect(ignoredOutcomes.some(({ resolution }) => resolution.reason !== null)).toBe(true)

    for (const { vector, resolution } of reportedOutcomes) {
      expect(resolution.reason).toBe(vector.reason)
    }
  })
})
