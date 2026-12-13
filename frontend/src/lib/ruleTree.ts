import type { Rule } from '@/types/domain'

/**
 * The sorted Rule forest the reader derives from its loaded content. Rules from
 * every loaded Module share one `childrenMap` and depth map; the flattened list
 * stays per Module for range calculations.
 */
export interface RuleTree {
  /** parent_id (or null for roots) → Rules ordered by sort_order. */
  childrenMap: Map<string | null, Rule[]>
  /** Rule id → depth, where Module roots are 0. Unreachable orphans are absent. */
  ruleDepths: Map<string, number>
  /** Module id → that Module's top-level Rules, ordered by sort_order. */
  rootRulesByModule: Map<string, Rule[]>
  /** Each Module's Rules in depth-first order, roots ordered by sort_order. */
  flattenedRulesByModule: Map<string, Rule[]>
}

function bySortOrder(a: Rule, b: Rule): number {
  return a.sort_order - b.sort_order
}

/**
 * Build the reader's Rule forest once. Every tree consumer (tree rendering,
 * depth-based loading, and Rule ranges) projects from this result instead of
 * re-walking the content maps.
 */
export function buildRuleTree(rulesByModule: Record<string, Rule[]>): RuleTree {
  const childrenMap = new Map<string | null, Rule[]>()
  for (const rules of Object.values(rulesByModule)) {
    for (const rule of rules) {
      const bucket = childrenMap.get(rule.parent_id)
      if (bucket) bucket.push(rule)
      else childrenMap.set(rule.parent_id, [rule])
    }
  }
  for (const bucket of childrenMap.values()) bucket.sort(bySortOrder)

  const ruleDepths = new Map<string, number>()
  function assignDepths(rules: Rule[], depth: number): void {
    for (const rule of rules) {
      ruleDepths.set(rule.id, depth)
      const children = childrenMap.get(rule.id)
      if (children) assignDepths(children, depth + 1)
    }
  }
  assignDepths(childrenMap.get(null) ?? [], 0)

  const rootRulesByModule = new Map<string, Rule[]>()
  const flattenedRulesByModule = new Map<string, Rule[]>()
  for (const [moduleId, moduleRules] of Object.entries(rulesByModule)) {
    const roots = moduleRules.filter((rule) => rule.parent_id === null).sort(bySortOrder)
    rootRulesByModule.set(moduleId, roots)

    const flattened: Rule[] = []
    function traverse(rules: Rule[]): void {
      for (const rule of rules) {
        flattened.push(rule)
        const children = childrenMap.get(rule.id)
        if (children) traverse(children)
      }
    }
    traverse(roots)
    flattenedRulesByModule.set(moduleId, flattened)
  }

  return { childrenMap, ruleDepths, rootRulesByModule, flattenedRulesByModule }
}
