import { describe, it, expect } from 'vitest'
import { buildRuleTree } from '@/lib/ruleTree'
import { makeRule } from './helpers/fakeContentSource'

describe('buildRuleTree', () => {
  it('returns empty maps for empty input', () => {
    const tree = buildRuleTree({})

    expect(tree.childrenMap.size).toBe(0)
    expect(tree.ruleDepths.size).toBe(0)
    expect(tree.rootRulesByModule.size).toBe(0)
    expect(tree.flattenedRulesByModule.size).toBe(0)
  })

  it('projects each Module root list in sort_order from the shared forest', () => {
    const tree = buildRuleTree({
      core: [
        makeRule('c2', { module_id: 'core', number: 'c2', title: 'Rule', content: '', sort_order: 2}),
        makeRule('c1', { module_id: 'core', number: 'c1', title: 'Rule', content: '', sort_order: 1}),
        makeRule('c1a', { module_id: 'core', number: 'c1a', title: 'Rule', content: '', parent_id: 'c1', sort_order: 1}),
      ],
      exp: [makeRule('e1', { module_id: 'exp', number: 'e1', title: 'Rule', content: '', sort_order: 1})],
    })

    expect(tree.rootRulesByModule.get('core')?.map((rule) => rule.id)).toEqual(['c1', 'c2'])
    expect(tree.rootRulesByModule.get('exp')?.map((rule) => rule.id)).toEqual(['e1'])
  })

  it('gives every Module a root list, even when it has no roots', () => {
    const tree = buildRuleTree({
      mod1: [makeRule('orphan', { module_id: 'mod1', number: 'orphan', title: 'Rule', content: '', parent_id: 'missing'})],
    })

    expect(tree.rootRulesByModule.get('mod1')).toEqual([])
  })

  it('groups rules by parent_id and sorts every bucket by sort_order', () => {
    const r1 = makeRule('r1', { module_id: 'mod1', number: 'r1', title: 'Rule', content: '', sort_order: 1})
    const r2 = makeRule('r2', { module_id: 'mod1', number: 'r2', title: 'Rule', content: '', sort_order: 2})
    const r1a = makeRule('r1a', { module_id: 'mod1', number: 'r1a', title: 'Rule', content: '', parent_id: 'r1', sort_order: 1})
    const r1b = makeRule('r1b', { module_id: 'mod1', number: 'r1b', title: 'Rule', content: '', parent_id: 'r1', sort_order: 0})

    const tree = buildRuleTree({ mod1: [r2, r1b, r1, r1a] })

    expect(tree.childrenMap.get(null)?.map((rule) => rule.id)).toEqual(['r1', 'r2'])
    expect(tree.childrenMap.get('r1')?.map((rule) => rule.id)).toEqual(['r1b', 'r1a'])
    expect(tree.childrenMap.get('r2')).toBeUndefined()
  })

  it('assigns depths by depth-first traversal from the roots', () => {
    const tree = buildRuleTree({
      mod1: [
        makeRule('r1', { module_id: 'mod1', number: 'r1', title: 'Rule', content: '', sort_order: 1}),
        makeRule('r1a', { module_id: 'mod1', number: 'r1a', title: 'Rule', content: '', parent_id: 'r1', sort_order: 1}),
        makeRule('r1a1', { module_id: 'mod1', number: 'r1a1', title: 'Rule', content: '', parent_id: 'r1a', sort_order: 1}),
        makeRule('r2', { module_id: 'mod1', number: 'r2', title: 'Rule', content: '', sort_order: 2}),
      ],
    })

    expect([...tree.ruleDepths.entries()]).toEqual([
      ['r1', 0],
      ['r1a', 1],
      ['r1a1', 2],
      ['r2', 0],
    ])
  })

  it('leaves rules unreachable from a root out of the depth map', () => {
    const tree = buildRuleTree({
      mod1: [makeRule('orphan', { module_id: 'mod1', number: 'orphan', title: 'Rule', content: '', parent_id: 'missing'})],
    })

    expect(tree.ruleDepths.has('orphan')).toBe(false)
    expect(tree.childrenMap.get('missing')?.map((rule) => rule.id)).toEqual(['orphan'])
  })

  it('flattens each Module in depth-first order', () => {
    const tree = buildRuleTree({
      mod1: [
        makeRule('r1', { module_id: 'mod1', number: 'r1', title: 'Rule', content: '', sort_order: 1}),
        makeRule('r1a', { module_id: 'mod1', number: 'r1a', title: 'Rule', content: '', parent_id: 'r1', sort_order: 1}),
        makeRule('r1a1', { module_id: 'mod1', number: 'r1a1', title: 'Rule', content: '', parent_id: 'r1a', sort_order: 1}),
        makeRule('r2', { module_id: 'mod1', number: 'r2', title: 'Rule', content: '', sort_order: 2}),
      ],
    })

    expect(tree.flattenedRulesByModule.get('mod1')?.map((rule) => rule.id)).toEqual([
      'r1',
      'r1a',
      'r1a1',
      'r2',
    ])
  })

  it('keeps per-Module flattened order while sharing one forest across Modules', () => {
    const tree = buildRuleTree({
      core: [
        makeRule('c1', { module_id: 'core', number: 'c1', title: 'Rule', content: '', sort_order: 1}),
        makeRule('c1a', { module_id: 'core', number: 'c1a', title: 'Rule', content: '', parent_id: 'c1', sort_order: 1}),
      ],
      exp: [makeRule('e1', { module_id: 'exp', number: 'e1', title: 'Rule', content: '', sort_order: 1 }), makeRule('e2', { module_id: 'exp', number: 'e2', title: 'Rule', content: '', sort_order: 2 })],
    })

    expect(tree.flattenedRulesByModule.get('core')?.map((rule) => rule.id)).toEqual(['c1', 'c1a'])
    expect(tree.flattenedRulesByModule.get('exp')?.map((rule) => rule.id)).toEqual(['e1', 'e2'])
    expect(tree.childrenMap.get(null)?.map((rule) => rule.id)).toEqual(['c1', 'e1', 'e2'])
    expect(tree.ruleDepths.get('c1a')).toBe(1)
    expect(tree.ruleDepths.get('e2')).toBe(0)
  })
})
