import { describe, expect, it } from 'vitest'
import {
  appendRule,
  createContentMutations,
  locateAndReplace,
  removeRuleSubtree,
} from '@/lib/contentMutations'
import type { MutatedKind } from '@/lib/contentMutations'
import type { ApiResult } from '@/lib/http'
import {
  makeIndexEntry as sharedIndexEntry,
  makeRule as sharedRule,
} from './helpers/fakeContentSource'
import type { ContentMode, IndexEntry, Rule } from '@/types/domain'

function makeRule(id: string, parentId: string | null = null, overrides: Partial<Rule> = {}): Rule {
  return sharedRule(id, {
    module_id: 'mod1',
    parent_id: parentId,
    number: id,
    title: `Original ${id}`,
    content: 'old\ntext',
    sort_order: 0,
    ...overrides,
  })
}

function makeIndexEntry(id: string, term: string): IndexEntry {
  return sharedIndexEntry(id, { module_id: 'mod1', term })
}

interface SavedCopyCall {
  systemId: string
  moduleId: string
  source: ContentMode
  kind: MutatedKind
  expectedVersionId?: string
}

interface WriteCall {
  method: 'post' | 'put' | 'patch' | 'del'
  url: string
  body: unknown
}

type WriteMethod = WriteCall['method']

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
  const writes: WriteCall[] = []
  const manifestRefreshes: string[] = []
  const responses = new Map<WriteMethod, ApiResult<unknown>>()
  let readOnly = false
  let canViewDraft = true
  let usesDraftContent = true

  async function write<T>(
    method: WriteMethod,
    url: string,
    body?: unknown,
  ): Promise<ApiResult<T>> {
    writes.push({ method, url, body })
    const response = responses.get(method)
    if (!response) throw new Error(`No ${method} response configured for ${url}`)
    return response as ApiResult<T>
  }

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
    post: <T, D = unknown>(url: string, data: D) => write<T>('post', url, data),
    put: <T, D = unknown>(url: string, data: D) => write<T>('put', url, data),
    patch: <T, D = unknown>(url: string, data: D) => write<T>('patch', url, data),
    del: <T, D = unknown>(url: string, data?: D) => write<T>('del', url, data),
    isReadOnly: () => readOnly,
    canViewDraft: () => canViewDraft,
    usesDraftContent: () => usesDraftContent,
    refreshManifest: async (systemId) => {
      manifestRefreshes.push(systemId)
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
    writes,
    manifestRefreshes,
    respond(method: WriteMethod, response: ApiResult<unknown>): void {
      responses.set(method, response)
    },
    setReadOnly(value: boolean): void {
      readOnly = value
    },
    setCanViewDraft(value: boolean): void {
      canViewDraft = value
    },
    setUsesDraftContent(value: boolean): void {
      usesDraftContent = value
    },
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

describe('one Rule append rule', () => {
  it('appends a new Rule after the existing ones without touching their identity', () => {
    const first = makeRule('r1')
    const created = makeRule('r2')

    const next = appendRule([first], created)

    expect(next.map((rule) => rule.id)).toEqual(['r1', 'r2'])
    expect(next[0]).toBe(first)
    expect(next[1]).toBe(created)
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

describe('the content mutation seam mirroring rules', () => {
  it('applies a Rule edit to the loaded Rules and the saved Draft copy', async () => {
    const harness = createHarness([makeRule('r1'), makeRule('r2')])
    const edited = { ...makeRule('r1'), title: 'Edited r1', content: 'wire\ntext' }

    await harness.seam.editRule(
      'sys1',
      'mod1',
      'r1',
      { live: edited, saved: edited },
      { source: 'draft' },
    )

    expect(harness.liveRules['mod1']?.map((rule) => rule.title)).toEqual(['Edited r1', 'Original r2'])
    expect(harness.liveRules['mod1']?.[0]?.content).toBe('wire\ntext')
    expect(harness.savedRules('draft')[0]).toMatchObject({
      title: 'Edited r1',
      content: 'wire\ntext',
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
})

describe('the content mutation seam full Rule write path', () => {
  const updateValues = {
    number: '1.r1',
    title: 'Edited r1',
    content: 'wire\ntext',
    parent_id: null,
    sort_order: 0,
  }

  it('denies updateRule when read-only or without Draft permission before requesting', async () => {
    const harness = createHarness([makeRule('r1')])
    harness.setReadOnly(true)

    const readOnlyResult = await harness.seam.updateRule('sys1', 'mod1', 'r1', updateValues)
    expect(readOnlyResult).toEqual({
      ok: false,
      errors: { form: 'Sign in and reconnect to save changes.' },
    })

    harness.setReadOnly(false)
    harness.setCanViewDraft(false)
    const unpermittedResult = await harness.seam.updateRule('sys1', 'mod1', 'r1', updateValues)
    expect(unpermittedResult).toEqual({
      ok: false,
      errors: { form: 'Sign in and reconnect to save changes.' },
    })

    expect(harness.writes).toEqual([])
    expect(harness.liveRules['mod1']?.[0]?.title).toBe('Original r1')
    expect(harness.savedRules('draft')[0]?.title).toBe('Original r1')
    expect(harness.savedCalls).toEqual([])
  })

  it('builds the full Rule body, PUTs it, keeps canonical content, and mirrors Draft', async () => {
    const harness = createHarness([makeRule('r1')])
    harness.respond('put', {
      ok: true,
      data: { data: makeRule('r1', null, { title: 'Edited r1', content: 'wire\ntext' }) },
    })

    const result = await harness.seam.updateRule('sys1', 'mod1', 'r1', updateValues)

    expect(harness.writes).toEqual([
      {
        method: 'put',
        url: '/systems/sys1/modules/mod1/rules/r1',
        body: {
          number: '1.r1',
          title: 'Edited r1',
          content: 'wire\ntext',
          parent_id: null,
          sort_order: 0,
        },
      },
    ])
    expect(result).toMatchObject({
      ok: true,
      data: { id: 'r1', title: 'Edited r1', content: 'wire\ntext' },
    })
    expect(harness.liveRules['mod1']?.[0]).toMatchObject({
      title: 'Edited r1',
      content: 'wire\ntext',
    })
    expect(harness.savedRules('draft')[0]).toMatchObject({
      title: 'Edited r1',
      content: 'wire\ntext',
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

  it('patches only the saved Draft copy when the reader displays Released content', async () => {
    const harness = createHarness([makeRule('r1')])
    harness.setUsesDraftContent(false)
    harness.respond('put', {
      ok: true,
      data: { data: makeRule('r1', null, { title: 'Edited r1', content: 'wire\ntext' }) },
    })

    await harness.seam.updateRule('sys1', 'mod1', 'r1', updateValues)

    expect(harness.liveRules['mod1']?.[0]?.title).toBe('Original r1')
    expect(harness.savedRules('draft')[0]?.title).toBe('Edited r1')
  })

  it('normalizes CRLF input in the request and saved-copy mirror to LF', async () => {
    const harness = createHarness([makeRule('r1')])
    harness.respond('put', {
      ok: true,
      data: { data: makeRule('r1', null, { title: 'Edited r1', content: 'first\nsecond' }) },
    })

    await harness.seam.updateRule('sys1', 'mod1', 'r1', {
      ...updateValues,
      content: 'first\r\nsecond',
    })

    expect(harness.writes[0]?.body).toMatchObject({ content: 'first\nsecond' })
    expect(harness.liveRules['mod1']?.[0]?.content).toBe('first\nsecond')
    expect(harness.savedRules('draft')[0]?.content).toBe('first\nsecond')
  })

  it('leaves live content and saved copies untouched when updateRule fails', async () => {
    const harness = createHarness([makeRule('r1')])
    harness.respond('put', { ok: false, errors: { title: 'Title is required.' } })
    const liveBefore = harness.liveRules['mod1']
    const savedBefore = harness.savedRules('draft')

    const result = await harness.seam.updateRule('sys1', 'mod1', 'r1', updateValues)

    expect(result).toEqual({ ok: false, errors: { title: 'Title is required.' } })
    expect(harness.liveRules['mod1']).toBe(liveBefore)
    expect(harness.savedRules('draft')).toBe(savedBefore)
    expect(harness.savedCalls).toEqual([])
  })
})

describe('the content mutation seam full Rule create path', () => {
  const createValues = {
    number: '1.r2',
    title: 'New rule',
    content: 'new\r\ntext',
    parent_id: 'r1',
    sort_order: 3,
  }

  it('denies createRule when read-only or without Draft permission before requesting', async () => {
    const harness = createHarness([makeRule('r1')])
    harness.setReadOnly(true)

    const readOnlyResult = await harness.seam.createRule('sys1', 'mod1', createValues)
    expect(readOnlyResult).toEqual({
      ok: false,
      errors: { form: 'Sign in and reconnect to save changes.' },
    })

    harness.setReadOnly(false)
    harness.setCanViewDraft(false)
    const unpermittedResult = await harness.seam.createRule('sys1', 'mod1', createValues)
    expect(unpermittedResult).toEqual({
      ok: false,
      errors: { form: 'Sign in and reconnect to save changes.' },
    })

    expect(harness.writes).toEqual([])
    expect(harness.liveRules['mod1']?.map((rule) => rule.id)).toEqual(['r1'])
    expect(harness.savedRules('draft').map((rule) => rule.id)).toEqual(['r1'])
    expect(harness.savedCalls).toEqual([])
  })

  it('POSTs the normalized create body and appends the Rule to loaded and saved Draft copies', async () => {
    const harness = createHarness([makeRule('r1')])
    const created = makeRule('r2', 'r1', { title: 'New rule', content: 'wire\r\ntext', sort_order: 3 })
    harness.respond('post', { ok: true, data: { data: created } })

    const result = await harness.seam.createRule('sys1', 'mod1', createValues)

    expect(harness.writes).toEqual([
      {
        method: 'post',
        url: '/systems/sys1/modules/mod1/rules',
        body: {
          number: '1.r2',
          title: 'New rule',
          content: 'new\ntext',
          parent_id: 'r1',
          sort_order: 3,
        },
      },
    ])
    expect(result).toMatchObject({
      ok: true,
      data: { id: 'r2', title: 'New rule', content: 'wire\ntext' },
    })
    expect(harness.liveRules['mod1']?.map((rule) => rule.id)).toEqual(['r1', 'r2'])
    expect(harness.savedRules('draft').map((rule) => rule.id)).toEqual(['r1', 'r2'])
    expect(harness.savedRules('draft')[1]?.content).toBe('wire\ntext')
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

  it('appends only to the saved Draft copy when Released content is displayed', async () => {
    const harness = createHarness([makeRule('r1')])
    harness.setUsesDraftContent(false)
    harness.respond('post', {
      ok: true,
      data: { data: makeRule('r2', 'r1', { title: 'New rule', sort_order: 3 }) },
    })

    await harness.seam.createRule('sys1', 'mod1', createValues)

    expect(harness.liveRules['mod1']?.map((rule) => rule.id)).toEqual(['r1'])
    expect(harness.savedRules('draft').map((rule) => rule.id)).toEqual(['r1', 'r2'])
  })

  it('leaves live content and saved copies untouched when createRule fails', async () => {
    const harness = createHarness([makeRule('r1')])
    harness.respond('post', { ok: false, errors: { number: 'Number is required.' } })
    const liveBefore = harness.liveRules['mod1']
    const savedBefore = harness.savedRules('draft')

    const result = await harness.seam.createRule('sys1', 'mod1', createValues)

    expect(result).toEqual({ ok: false, errors: { number: 'Number is required.' } })
    expect(harness.liveRules['mod1']).toBe(liveBefore)
    expect(harness.savedRules('draft')).toBe(savedBefore)
    expect(harness.savedCalls).toEqual([])
  })
})

describe('the content mutation seam full Index write path', () => {
  const updateValues = {
    term: 'New term',
    definition: 'A definition.',
    notes: '',
    parent_id: null,
    rule_refs: [],
    see_also: [],
  }

  it('denies updateIndexEntry when read-only or without Draft permission before requesting', async () => {
    const harness = createHarness([], [makeIndexEntry('e1', 'Old term')])
    harness.setReadOnly(true)

    const readOnlyResult = await harness.seam.updateIndexEntry(
      'sys1',
      'mod1',
      'e1',
      updateValues,
    )
    expect(readOnlyResult).toEqual({
      ok: false,
      errors: { form: 'Sign in and reconnect to edit this content.' },
    })

    harness.setReadOnly(false)
    harness.setCanViewDraft(false)
    const unpermittedResult = await harness.seam.updateIndexEntry(
      'sys1',
      'mod1',
      'e1',
      updateValues,
    )
    expect(unpermittedResult).toEqual({
      ok: false,
      errors: { form: 'Sign in and reconnect to edit this content.' },
    })

    expect(harness.writes).toEqual([])
    expect(harness.liveIndex['mod1']?.[0]?.term).toBe('Old term')
    expect(harness.savedIndex('draft')[0]?.term).toBe('Old term')
    expect(harness.savedCalls).toEqual([])
  })

  it('builds the full Index body, PUTs it, normalizes the response, and mirrors Draft', async () => {
    const harness = createHarness([], [makeIndexEntry('e1', 'Old term')])
    harness.respond('put', {
      ok: true,
      data: { data: makeIndexEntry('e1', 'New term') },
    })

    const result = await harness.seam.updateIndexEntry('sys1', 'mod1', 'e1', updateValues)

    expect(harness.writes).toEqual([
      {
        method: 'put',
        url: '/systems/sys1/modules/mod1/index-entries/e1',
        body: {
          term: 'New term',
          definition: 'A definition.',
          notes: '',
          parent_id: null,
          relations: { rule_refs: [], see_also: [] },
        },
      },
    ])
    expect(result).toMatchObject({ ok: true, data: { id: 'e1', term: 'New term' } })
    expect(harness.liveIndex['mod1']?.[0]?.term).toBe('New term')
    expect(harness.savedIndex('draft')[0]?.term).toBe('New term')
  })

  it('patches only the saved copy when Released content is displayed', async () => {
    const harness = createHarness([], [makeIndexEntry('e1', 'Old term')])
    harness.setUsesDraftContent(false)
    harness.respond('put', {
      ok: true,
      data: { data: makeIndexEntry('e1', 'New term') },
    })

    await harness.seam.updateIndexEntry('sys1', 'mod1', 'e1', updateValues)

    expect(harness.liveIndex['mod1']?.[0]?.term).toBe('Old term')
    expect(harness.savedIndex('draft')[0]?.term).toBe('New term')
  })

  it('leaves live content and saved copies untouched when updateIndexEntry fails', async () => {
    const harness = createHarness([], [makeIndexEntry('e1', 'Old term')])
    harness.respond('put', { ok: false, errors: { term: 'Term is required.' } })
    const liveBefore = harness.liveIndex['mod1']
    const savedBefore = harness.savedIndex('draft')

    const result = await harness.seam.updateIndexEntry('sys1', 'mod1', 'e1', updateValues)

    expect(result).toEqual({ ok: false, errors: { term: 'Term is required.' } })
    expect(harness.liveIndex['mod1']).toBe(liveBefore)
    expect(harness.savedIndex('draft')).toBe(savedBefore)
    expect(harness.savedCalls).toEqual([])
  })
})

describe('the content mutation seam released amendment path', () => {
  function createAmendHarness(): ReturnType<typeof createHarness> {
    const harness = createHarness([makeRule('r1', null, { content: 'old\ntext' })])
    harness.setSavedRules('release', [
      makeRule('snap-r1', null, { rule_id: 'r1', content: 'old\ntext' }),
    ])
    return harness
  }

  it('denies amendReleasedRule when read-only or without Draft permission before requesting', async () => {
    const harness = createAmendHarness()
    harness.setReadOnly(true)

    const readOnlyResult = await harness.seam.amendReleasedRule(
      'sys1',
      'mod1',
      'v1',
      'snap-r1',
      3,
      'Corrected content',
    )
    expect(readOnlyResult).toEqual({
      ok: false,
      errors: { form: 'Sign in and reconnect to save changes.' },
    })

    harness.setReadOnly(false)
    harness.setCanViewDraft(false)
    const unpermittedResult = await harness.seam.amendReleasedRule(
      'sys1',
      'mod1',
      'v1',
      'snap-r1',
      3,
      'Corrected content',
    )
    expect(unpermittedResult).toEqual({
      ok: false,
      errors: { form: 'Sign in and reconnect to save changes.' },
    })

    expect(harness.writes).toEqual([])
    expect(harness.manifestRefreshes).toEqual([])
    expect(harness.liveRules['mod1']?.[0]?.content).toBe('old\ntext')
    expect(harness.savedRules('release')[0]?.content).toBe('old\ntext')
    expect(harness.savedCalls).toEqual([])
  })

  it('PATCHes the amend body, refreshes the manifest, and mirrors a displayed Released copy', async () => {
    const harness = createAmendHarness()
    harness.setUsesDraftContent(false)
    harness.respond('patch', { ok: true, data: { data: { revision: 4 } } })

    const result = await harness.seam.amendReleasedRule(
      'sys1',
      'mod1',
      'v1',
      'snap-r1',
      3,
      'Corrected\ncontent',
      'r1',
    )

    expect(harness.writes).toEqual([
      {
        method: 'patch',
        url: '/systems/sys1/modules/mod1/versions/v1/amend',
        body: {
          entity_type: 'rule',
          entity_id: 'snap-r1',
          expected_revision: 3,
          content: { content: 'Corrected\ncontent' },
        },
      },
    ])
    expect(harness.manifestRefreshes).toEqual(['sys1'])
    expect(result).toEqual({ ok: true, data: { revision: 4 } })
    expect(harness.liveRules['mod1']?.[0]?.content).toBe('Corrected\ncontent')
    expect(harness.savedRules('release')[0]?.content).toBe('Corrected\ncontent')
    expect(harness.savedCalls).toEqual([
      {
        systemId: 'sys1',
        moduleId: 'mod1',
        source: 'release',
        kind: 'rules',
        expectedVersionId: 'v1',
      },
    ])
  })

  it('leaves the displayed Draft alone and patches the version-guarded saved copy', async () => {
    const harness = createAmendHarness()
    harness.setUsesDraftContent(true)
    harness.respond('patch', { ok: true, data: { data: { revision: 1 } } })

    await harness.seam.amendReleasedRule(
      'sys1',
      'mod1',
      'v1',
      'snap-r1',
      0,
      'Corrected\ncontent',
      'r1',
    )

    expect(harness.liveRules['mod1']?.[0]?.content).toBe('old\ntext')
    expect(harness.savedRules('release')[0]?.content).toBe('Corrected\ncontent')
    expect(harness.savedCalls[0]).toMatchObject({
      source: 'release',
      expectedVersionId: 'v1',
    })
  })

  it('leaves live content, saved copies, and the manifest untouched when amend fails', async () => {
    const harness = createAmendHarness()
    harness.setUsesDraftContent(false)
    harness.respond('patch', { ok: false, errors: { expected_revision: 'Conflict.' } })
    const liveBefore = harness.liveRules['mod1']
    const savedBefore = harness.savedRules('release')

    const result = await harness.seam.amendReleasedRule(
      'sys1',
      'mod1',
      'v1',
      'snap-r1',
      3,
      'Corrected content',
      'r1',
    )

    expect(result).toEqual({ ok: false, errors: { expected_revision: 'Conflict.' } })
    expect(harness.manifestRefreshes).toEqual([])
    expect(harness.liveRules['mod1']).toBe(liveBefore)
    expect(harness.savedRules('release')).toBe(savedBefore)
    expect(harness.savedCalls).toEqual([])
  })
})

describe('the content mutation seam full Rule delete path', () => {
  it('denies deleteRule when read-only or without Draft permission before requesting', async () => {
    const harness = createHarness([makeRule('r1'), makeRule('r2', 'r1')])
    harness.setReadOnly(true)

    const readOnlyResult = await harness.seam.deleteRule('sys1', 'mod1', 'r1', 'recursive')
    expect(readOnlyResult).toEqual({
      ok: false,
      errors: { form: 'Sign in and reconnect to delete this content.' },
    })

    harness.setReadOnly(false)
    harness.setCanViewDraft(false)
    const unpermittedResult = await harness.seam.deleteRule('sys1', 'mod1', 'r1', 'recursive')
    expect(unpermittedResult).toEqual({
      ok: false,
      errors: { form: 'Sign in and reconnect to delete this content.' },
    })

    expect(harness.writes).toEqual([])
    expect(harness.liveRules['mod1']?.map((rule) => rule.id)).toEqual(['r1', 'r2'])
    expect(harness.savedRules('draft').map((rule) => rule.id)).toEqual(['r1', 'r2'])
    expect(harness.savedCalls).toEqual([])
  })

  it('DELETEs with the mode and removes the subtree from the loaded Rules and saved Draft copy', async () => {
    const harness = createHarness([makeRule('r1'), makeRule('r2', 'r1'), makeRule('r3')])
    harness.respond('del', { ok: true, data: undefined })

    const result = await harness.seam.deleteRule('sys1', 'mod1', 'r1', 'recursive')

    expect(result).toEqual({ ok: true, data: undefined })
    expect(harness.writes).toEqual([
      {
        method: 'del',
        url: '/systems/sys1/modules/mod1/rules/r1',
        body: { mode: 'recursive' },
      },
    ])
    expect(harness.liveRules['mod1']?.map((rule) => rule.id)).toEqual(['r3'])
    expect(harness.savedRules('draft').map((rule) => rule.id)).toEqual(['r3'])
  })

  it('re-parents children in both copies when deleting in reparent mode', async () => {
    const harness = createHarness([makeRule('r1'), makeRule('r2', 'r1'), makeRule('r3')])
    harness.respond('del', { ok: true, data: undefined })

    await harness.seam.deleteRule('sys1', 'mod1', 'r1', 're_parent')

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
    harness.setUsesDraftContent(false)
    harness.respond('del', { ok: true, data: undefined })

    await harness.seam.deleteRule('sys1', 'mod1', 'r1', 'recursive')

    expect(harness.liveRules['mod1']?.map((rule) => rule.id)).toEqual(['r1', 'r2'])
    expect(harness.savedRules('draft').map((rule) => rule.id)).toEqual(['r2'])
  })

  it('leaves live content and saved copies untouched when the delete request fails', async () => {
    const harness = createHarness([makeRule('r1'), makeRule('r2')])
    harness.respond('del', { ok: false, errors: { base: 'Nope' } })
    const liveBefore = harness.liveRules['mod1']
    const savedBefore = harness.savedRules('draft')

    const result = await harness.seam.deleteRule('sys1', 'mod1', 'r1', 'recursive')

    expect(result).toEqual({ ok: false, errors: { base: 'Nope' } })
    expect(harness.liveRules['mod1']).toBe(liveBefore)
    expect(harness.savedRules('draft')).toBe(savedBefore)
    expect(harness.savedCalls).toEqual([])
  })
})
