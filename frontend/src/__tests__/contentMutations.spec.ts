import { describe, expect, it } from 'vitest'
import {
  createContentMutations,
  locateAndReplace,
  removeRuleSubtree,
} from '@/lib/contentMutations'
import type { MutatedKind } from '@/lib/contentMutations'
import type { ContentMode, IndexEntry, Rule } from '@/types/domain'

function makeRule(id: string, parentId: string | null = null): Rule {
  return {
    id,
    module_id: 'mod1',
    parent_id: parentId,
    number: id,
    title: `Original ${id}`,
    content: 'old<br>text',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeIndexEntry(id: string, term: string): IndexEntry {
  return {
    id,
    module_id: 'mod1',
    parent_id: null,
    term,
    definition: 'A definition.',
    notes: null,
    relations: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

interface SavedCopyCall {
  systemId: string
  moduleId: string
  source: ContentMode
  kind: MutatedKind
  expectedVersionId?: string
}

function createHarness(seedRules: Rule[] = [], seedIndex: IndexEntry[] = []) {
  const liveRules: Record<string, Rule[]> = { mod1: seedRules }
  const liveIndex: Record<string, IndexEntry[]> = { mod1: seedIndex }
  const savedRules: Record<ContentMode, Rule[]> = {
    draft: seedRules.map((rule) => ({ ...rule })),
    release: [],
  }
  const savedIndex: Record<ContentMode, IndexEntry[]> = {
    draft: seedIndex.map((entry) => ({ ...entry })),
    release: [],
  }
  const savedCalls: SavedCopyCall[] = []

  const seam = createContentMutations({
    loadedRules: (moduleId) => liveRules[moduleId],
    storeRules: (moduleId, rules) => {
      liveRules[moduleId] = rules
    },
    loadedIndexEntries: (moduleId) => liveIndex[moduleId],
    storeIndexEntries: (moduleId, entries) => {
      liveIndex[moduleId] = entries
    },
    patchSavedCopy: async (systemId, moduleId, source, kind, change, expectedVersionId) => {
      savedCalls.push({ systemId, moduleId, source, kind, expectedVersionId })
      if (kind === 'rules') {
        const patchRules = change as unknown as (items: Rule[]) => Rule[]
        savedRules[source] = patchRules(savedRules[source])
      } else {
        const patchIndex = change as unknown as (items: IndexEntry[]) => IndexEntry[]
        savedIndex[source] = patchIndex(savedIndex[source])
      }
    },
  })

  return {
    seam,
    liveRules,
    liveIndex,
    savedRules: (source: ContentMode): Rule[] => savedRules[source],
    setSavedRules: (source: ContentMode, rules: Rule[]): void => {
      savedRules[source] = rules
    },
    savedIndex: (source: ContentMode): IndexEntry[] => savedIndex[source],
    savedCalls,
  }
}

describe('one locate-and-replace rule', () => {
  it('replaces the entity with the matching stable id and keeps every other one', () => {
    const first = makeRule('r1')
    const second = makeRule('r2')
    const replacement = { ...second, title: 'Edited r2' }

    const next = locateAndReplace([first, second], 'r2', replacement)

    expect(next.map((rule) => rule.id)).toEqual(['r1', 'r2'])
    expect(next[0]).toBe(first)
    expect(next[1]).toBe(replacement)
  })

  it('patches the matched entity without touching the others', () => {
    const rules = [makeRule('r1'), makeRule('r2')]

    const next = locateAndReplace(rules, 'r1', (rule) => ({ ...rule, title: 'Patched r1' }))

    expect(next[0]?.title).toBe('Patched r1')
    expect(next[1]).toBe(rules[1])
  })

  it('returns the same list when no entity matches', () => {
    const rules = [makeRule('r1')]

    expect(locateAndReplace(rules, 'missing', makeRule('missing'))).toBe(rules)
  })
})

describe('one Rule removal rule', () => {
  const rules = [makeRule('r1'), makeRule('r2', 'r1'), makeRule('r3', 'r2'), makeRule('r4')]

  it('removes the Rule and re-parents its direct children in reparent mode', () => {
    const next = removeRuleSubtree(rules, 'r1', 're_parent')

    expect(next.map((rule) => [rule.id, rule.parent_id])).toEqual([
      ['r2', null],
      ['r3', 'r2'],
      ['r4', null],
    ])
  })

  it('removes the whole subtree in recursive mode', () => {
    const next = removeRuleSubtree(rules, 'r2', 'recursive')

    expect(next.map((rule) => rule.id)).toEqual(['r1', 'r4'])
  })

  it('returns the same list when the Rule is absent', () => {
    expect(removeRuleSubtree(rules, 'missing', 'recursive')).toBe(rules)
  })
})

describe('the content mutation seam', () => {
  it('applies a Rule edit to the loaded Rules and the saved Draft copy', async () => {
    const harness = createHarness([makeRule('r1'), makeRule('r2')])
    const edited = { ...makeRule('r1'), title: 'Edited r1', content: 'wire<br>text' }

    await harness.seam.editRule(
      'sys1',
      'mod1',
      'r1',
      { live: { ...edited, content: 'wire\ntext' }, saved: edited },
      { source: 'draft' },
    )

    expect(harness.liveRules['mod1']?.map((rule) => rule.title)).toEqual(['Edited r1', 'Original r2'])
    expect(harness.liveRules['mod1']?.[0]?.content).toBe('wire\ntext')
    expect(harness.savedRules('draft')[0]).toMatchObject({
      title: 'Edited r1',
      content: 'wire<br>text',
    })
    expect(harness.savedCalls).toEqual([
      {
        systemId: 'sys1',
        moduleId: 'mod1',
        source: 'draft',
        kind: 'rules',
        expectedVersionId: undefined,
      },
    ])
  })

  it('leaves the loaded Rules alone when the reader displays another source', async () => {
    const harness = createHarness([makeRule('r1')])
    const edited = { ...makeRule('r1'), title: 'Edited r1' }

    await harness.seam.editRule('sys1', 'mod1', 'r1', { saved: edited }, { source: 'draft' })

    expect(harness.liveRules['mod1']?.[0]?.title).toBe('Original r1')
    expect(harness.savedRules('draft')[0]?.title).toBe('Edited r1')
  })

  it('applies an Index entry edit to the loaded entries and the saved Draft copy', async () => {
    const harness = createHarness([], [makeIndexEntry('e1', 'Old term')])
    const edited = makeIndexEntry('e1', 'New term')

    await harness.seam.editIndexEntry(
      'sys1',
      'mod1',
      'e1',
      { live: edited, saved: edited },
      { source: 'draft' },
    )

    expect(harness.liveIndex['mod1']?.[0]?.term).toBe('New term')
    expect(harness.savedIndex('draft')[0]?.term).toBe('New term')
    expect(harness.savedCalls[0]?.kind).toBe('index')
  })

  it('forwards the released-copy version guard to the saved copy', async () => {
    const harness = createHarness([makeRule('r1')])
    harness.setSavedRules('release', [makeRule('r1')])

    await harness.seam.editRule(
      'sys1',
      'mod1',
      'r1',
      { saved: (rule) => ({ ...rule, content: 'amended<br>text' }) },
      { source: 'release', expectedVersionId: 'v1' },
    )

    expect(harness.liveRules['mod1']?.[0]?.content).toBe('old<br>text')
    expect(harness.savedRules('release')[0]?.content).toBe('amended<br>text')
    expect(harness.savedCalls[0]).toMatchObject({ source: 'release', expectedVersionId: 'v1' })
  })

  it('removes a Rule subtree from the loaded Rules and the saved Draft copy', async () => {
    const harness = createHarness([makeRule('r1'), makeRule('r2', 'r1'), makeRule('r3')])

    await harness.seam.deleteRule('sys1', 'mod1', 'r1', 'recursive', {
      source: 'draft',
      live: true,
    })

    expect(harness.liveRules['mod1']?.map((rule) => rule.id)).toEqual(['r3'])
    expect(harness.savedRules('draft').map((rule) => rule.id)).toEqual(['r3'])
  })

  it('re-parents children in both copies when deleting in reparent mode', async () => {
    const harness = createHarness([makeRule('r1'), makeRule('r2', 'r1'), makeRule('r3')])

    await harness.seam.deleteRule('sys1', 'mod1', 'r1', 're_parent', {
      source: 'draft',
      live: true,
    })

    expect(harness.liveRules['mod1']?.map((rule) => [rule.id, rule.parent_id])).toEqual([
      ['r2', null],
      ['r3', null],
    ])
    expect(harness.savedRules('draft').map((rule) => [rule.id, rule.parent_id])).toEqual([
      ['r2', null],
      ['r3', null],
    ])
  })

  it('only patches the saved copy when the reader displays another source', async () => {
    const harness = createHarness([makeRule('r1'), makeRule('r2')])

    await harness.seam.deleteRule('sys1', 'mod1', 'r1', 'recursive', {
      source: 'draft',
      live: false,
    })

    expect(harness.liveRules['mod1']?.map((rule) => rule.id)).toEqual(['r1', 'r2'])
    expect(harness.savedRules('draft').map((rule) => rule.id)).toEqual(['r2'])
  })
})
