import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { ...actual, request: contentSource.request }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import IndexTab from '@/components/systems/IndexTab.vue'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import IndexEntrySearchInput from '@/components/systems/IndexEntrySearchInput.vue'
import RuleSearchInput from '@/components/systems/RuleSearchInput.vue'
import { search } from '@/lib/search'
import { assembleSearchInput, hydrateSearchGroups } from '@/lib/searchResults'
import { SEARCH_DEBOUNCE_MS } from '@/lib/utils'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import {
  contentSource,
  makeIndexEntry,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import type { IndexEntry, ModulePermissions, Rule } from '@/types/domain'

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

interface SeedOptions {
  modules?: { id: string; isCore?: boolean; sortOrder?: number }[]
  selectedModuleId?: string | null
  rules?: Record<string, Rule[]>
  index?: Record<string, IndexEntry[]>
}

async function seed(options: SeedOptions = {}): Promise<ReturnType<typeof createPinia>> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const moduleSpecs = options.modules ?? [{ id: 'core', isCore: true }]
  await contentSource.seedSystem({
    modules: moduleSpecs.map((module) => ({ ...module, permissions: draftReader })),
  })
  useMembershipStore().setMembership(
    'sys1',
    makeMembership('sys1', { selected_module_id: options.selectedModuleId ?? null }),
  )
  const store = useContentStore()
  const moduleIds = new Set([
    ...moduleSpecs.map((module) => module.id),
    ...Object.keys(options.rules ?? {}),
    ...Object.keys(options.index ?? {}),
  ])
  for (const moduleId of moduleIds) {
    contentSource.seedDraftContent({
      moduleId,
      rules: options.rules?.[moduleId] ?? [],
      index: options.index?.[moduleId] ?? [],
    })
    await Promise.all([
      store.fetchRules('sys1', moduleId),
      store.fetchIndexEntries('sys1', moduleId),
    ])
  }
  return pinia
}

function rule(id: string, moduleId: string, number: string, title: string, overrides: Partial<Rule> = {}): Rule {
  return makeRule(id, { module_id: moduleId, number, title, content: '', ...overrides })
}

function entry(
  id: string,
  moduleId: string,
  term: string,
  definition: string,
  overrides: Partial<IndexEntry> = {},
): IndexEntry {
  return makeIndexEntry(id, { module_id: moduleId, term, definition, ...overrides })
}

describe('IndexTab search', () => {
  beforeEach(() => {
    contentSource.reset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('matches Index definitions, passes the snippet, and shows term matches first', async () => {
    const pinia = await seed({
      index: {
        core: [
          entry(
            'idx-def',
            'core',
            'Movement',
            'Alpha bravo charlie delta echo fire foxtrot golf hotel india juliet kilo lima mike november oscar',
          ),
          entry('idx-term', 'core', 'Fire', 'Resolve an attack.'),
        ],
      },
    })
    const wrapper = mount(IndexTab, { global: { plugins: [pinia] } })

    await wrapper.find('[data-test="index-search"]').setValue('fire')
    await vi.waitFor(() => {
      expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(2)
    })

    const results = wrapper.findAllComponents(IndexEntryResult)
    expect(results[0]?.props('entry').term).toBe('Fire')
    expect(results[0]?.props('snippet')).toBeUndefined()
    expect(results[1]?.props('entry').term).toBe('Movement')
    expect(results[1]?.props('snippet')).toContain('fire')
    expect(wrapper.text()).toContain('…')
  })

  it('uses the shared cap/show-all policy and resets expansion when the query changes', async () => {
    const index: IndexEntry[] = []
    for (let indexNumber = 0; indexNumber < 12; indexNumber += 1) {
      index.push(
        entry(
          `fire-${indexNumber}`,
          'core',
          `Fire ${String(indexNumber).padStart(2, '0')}`,
          'A fire entry.',
        ),
      )
      index.push(
        entry(
          `alpha-${indexNumber}`,
          'core',
          `Alpha ${String(indexNumber).padStart(2, '0')}`,
          'An alpha entry.',
        ),
      )
    }
    const pinia = await seed({ index: { core: index } })
    const wrapper = mount(IndexTab, { global: { plugins: [pinia] } })

    await wrapper.find('[data-test="index-search"]').setValue('fire')
    await vi.waitFor(() => {
      expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(10)
      expect(wrapper.text()).toContain('2 more…')
    })

    const more = wrapper.findAll('button').find((button) => button.text().includes('2 more…'))
    await more!.trigger('click')
    expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(12)
    expect(wrapper.text()).not.toContain('2 more…')

    await wrapper.find('[data-test="index-search"]').setValue('alpha')
    await vi.waitFor(() => {
      expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(10)
      expect(wrapper.text()).toContain('2 more…')
    })
  })

  it('renders the same hydrated Index rows as shared assembly/hydration', async () => {
    const pinia = await seed({
      index: {
        core: [
          entry(
            'idx-def',
            'core',
            'Movement',
            'Alpha bravo charlie delta echo fire foxtrot golf hotel india juliet kilo lima mike november oscar',
          ),
          entry('idx-term', 'core', 'Fire', 'Resolve an attack.'),
          entry('idx-hidden', 'core', 'Fire Hidden', ''),
        ],
      },
    })
    const store = useContentStore()
    const wrapper = mount(IndexTab, { global: { plugins: [pinia] } })

    await wrapper.find('[data-test="index-search"]').setValue('fire')
    await vi.waitFor(() => {
      expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(2)
    })

    const expected = hydrateSearchGroups(
      search(
        assembleSearchInput({
          query: 'fire',
          indexEntries: store.allIndexEntries,
          activeModuleIds: store.activeModules.map((module) => module.id),
          visibleIndexEntryIds: store.visibleIndexEntryIds,
        }),
      ),
      { indexEntriesById: store.indexEntriesById },
    )
    const expectedRows = expected
      .find((group) => group.kind === 'index')
      ?.results.map((item) => ({
        term: item.entry?.term,
        snippet: item.result.snippet,
      }))
    const renderedRows = wrapper.findAllComponents(IndexEntryResult).map((result) => ({
      term: result.props('entry').term,
      snippet: result.props('snippet'),
    }))

    expect(renderedRows).toEqual(expectedRows)
    expect(new Set(renderedRows.map((row) => row.term))).toEqual(
      new Set(['Movement', 'Fire']),
    )
  })

  it('keeps letter browsing separate with its own 50-entry cap', async () => {
    const index: IndexEntry[] = Array.from({ length: 52 }, (_, indexNumber) =>
      entry(
        `alpha-${indexNumber}`,
        'core',
        `A ${String(indexNumber).padStart(2, '0')}`,
        'An entry.',
      ),
    )
    const pinia = await seed({ index: { core: index } })
    const wrapper = mount(IndexTab, { global: { plugins: [pinia] } })

    const letter = wrapper.findAll('button').find((button) => button.text() === 'A')
    await letter!.trigger('click')

    expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(50)
    expect(wrapper.text()).toContain('2 more…')

    const more = wrapper.findAll('button').find((button) => button.text().includes('2 more…'))
    await more!.trigger('click')
    expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(52)
  })

  it('derives letters from visible top-level entries and sorts letter results deterministically', async () => {
    const pinia = await seed({
      modules: [
        { id: 'core', isCore: true },
        { id: 'mod-b', isCore: false, sortOrder: 1 },
        { id: 'mod-a', isCore: false, sortOrder: 2 },
      ],
      selectedModuleId: 'mod-b',
      index: {
        core: [
          entry('z-hidden', 'core', 'Zulu', '   '),
          entry('b-entry', 'core', 'Bravo', 'Bravo definition.'),
          entry('a-zulu', 'core', 'Apple', 'Apple definition.'),
          entry('a-root', 'core', '  Alpha  ', 'Alpha definition.'),
          entry('nested-x', 'core', 'Xylophone', 'Nested definition.', {
            parent_id: 'a-root',
          }),
        ],
        'mod-b': [
          entry('a-mod-b', 'mod-b', 'Apple', 'Module B apple.'),
          entry('a-shared', 'mod-b', 'Ant', 'Ant definition.'),
        ],
      },
    })
    const wrapper = mount(IndexTab, { global: { plugins: [pinia] } })

    const letters = wrapper
      .findAll('button')
      .map((button) => button.text())
      .filter((text) => /^[A-Z]$/.test(text))
    expect(letters).toEqual(['A', 'B'])

    const alpha = wrapper.findAll('button').find((button) => button.text() === 'A')
    await alpha!.trigger('click')

    expect(wrapper.findAllComponents(IndexEntryResult).map((result) => result.props('entry').id)).toEqual([
      'a-root',
      'a-shared',
      'a-zulu',
      'a-mod-b',
    ])

    const bravo = wrapper.findAll('button').find((button) => button.text() === 'B')
    await bravo!.trigger('click')
    expect(wrapper.findAllComponents(IndexEntryResult).map((result) => result.props('entry').id)).toEqual([
      'b-entry',
    ])
  })

  it('keeps the previous letter results during search debounce and switches mode once debounced', async () => {
    const pinia = await seed({
      index: {
        core: [
          entry('fire', 'core', 'Fire', 'Resolve an attack.'),
          entry('alpha', 'core', 'Alpha', 'First entry.'),
        ],
      },
    })
    const wrapper = mount(IndexTab, { global: { plugins: [pinia] } })
    vi.useFakeTimers()

    expect(wrapper.text()).toContain('Select a letter or search above.')
    const alpha = wrapper.findAll('button').find((button) => button.text() === 'A')
    await alpha!.trigger('click')
    expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(1)

    await wrapper.find('[data-test="index-search"]').setValue('fire')
    await nextTick()
    expect(wrapper.findAllComponents(IndexEntryResult).map((r) => r.props('entry').id)).toEqual([
      'alpha',
    ])
    expect(wrapper.text()).not.toContain('No results.')
    expect(wrapper.findAll('button').some((button) => button.text() === 'A')).toBe(true)

    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(wrapper.findAllComponents(IndexEntryResult).map((r) => r.props('entry').id)).toEqual([
      'fire',
    ])
    expect(wrapper.findAll('button').some((button) => button.text() === 'A')).toBe(false)

    await wrapper.find('[data-test="index-search"]').setValue('zzzz')
    await nextTick()
    expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(1)
    expect(wrapper.text()).not.toContain('No results.')

    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(0)
    expect(wrapper.text()).toContain('No results.')

    await wrapper.find('[data-test="index-search"]').setValue('')
    await nextTick()
    expect(wrapper.findAll('button').some((button) => button.text() === 'A')).toBe(false)
    expect(wrapper.text()).toContain('No results.')

    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(wrapper.text()).toContain('Select a letter or search above.')
    expect(wrapper.text()).not.toContain('No results.')
    expect(wrapper.findAll('button').some((button) => button.text() === 'A')).toBe(true)
  })
})

describe('RuleSearchInput', () => {
  beforeEach(() => {
    contentSource.reset()
  })

  it('uses shared Rule ranking with picker order (rank then number), ignores body, and emits the selected Rule', async () => {
    const pinia = await seed({
      rules: {
        core: [
          rule('parent', 'core', '1.2', 'Shared Parent'),
          rule('child', 'core', '1.1.1', 'Shared Child', { parent_id: 'parent' }),
          rule('body', 'core', '9.9', 'Nothing', { content: 'unique body text' }),
        ],
      },
    })
    const wrapper = mount(RuleSearchInput, {
      props: { moduleId: 'core' },
      global: { plugins: [pinia] },
    })

    await wrapper.find('input').setValue('shared')
    const buttons = wrapper.findAll('button')
    expect(buttons).toHaveLength(2)
    expect(buttons[0]?.text()).toContain('1.1.1')
    expect(buttons[0]?.text()).toContain('Shared Child')
    expect(buttons[1]?.text()).toContain('1.2')

    await buttons[0]!.trigger('click')
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ id: 'child', number: '1.1.1' })

    await wrapper.find('input').setValue('unique')
    expect(wrapper.text()).toContain('No matching rules')
    expect(wrapper.findAll('button')).toHaveLength(0)
  })

  it('keeps its exclusions and compact dropdown without a result cap', async () => {
    const rules = Array.from({ length: 12 }, (_, indexNumber) =>
      rule(`rule-${indexNumber}`, 'core', `1.${indexNumber}`, `Fire ${indexNumber}`),
    )
    const pinia = await seed({ rules: { core: rules } })

    const excludedIds = mount(RuleSearchInput, {
      props: { moduleId: 'core', excludedIds: new Set(['rule-0']) },
      global: { plugins: [pinia] },
    })
    await excludedIds.find('input').setValue('fire')
    const numbersById = excludedIds
      .findAll('button')
      .map((button) => button.find('span.font-mono').text())
    expect(numbersById).toHaveLength(11)
    expect(numbersById).not.toContain('1.0')
    excludedIds.unmount()

    const excludedNumbers = mount(RuleSearchInput, {
      props: { moduleId: 'core', excludedNumbers: new Set(['core:1.1']) },
      global: { plugins: [pinia] },
    })
    await excludedNumbers.find('input').setValue('fire')
    const numbersByNumber = excludedNumbers
      .findAll('button')
      .map((button) => button.find('span.font-mono').text())
    expect(numbersByNumber).toHaveLength(11)
    expect(numbersByNumber).not.toContain('1.1')
  })
})

describe('IndexEntrySearchInput', () => {
  beforeEach(() => {
    contentSource.reset()
  })

  it('matches terms only, keeps picker order (rank then term), and emits the selected entry', async () => {
    const pinia = await seed({
      index: {
        core: [
          entry('root-prefix', 'core', 'Firearms', 'Weapons.'),
          entry('nested-exact', 'core', 'Fire', 'Burning.', { parent_id: 'root-prefix' }),
          entry('definition-only', 'core', 'Movement', 'Units use fire while moving.'),
        ],
      },
    })
    const wrapper = mount(IndexEntrySearchInput, {
      props: { moduleId: 'core' },
      global: { plugins: [pinia] },
    })

    await wrapper.find('input').setValue('fire')
    const buttons = wrapper.findAll('button')
    expect(buttons.map((button) => button.text())).toEqual(['Fire', 'Firearms'])

    await buttons[0]!.trigger('click')
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ id: 'nested-exact' })

    await wrapper.find('input').setValue('moving')
    expect(wrapper.text()).toContain('No matching entries')
  })

  it('keeps rootOnly and exclusion behavior', async () => {
    const pinia = await seed({
      index: {
        core: [
          entry('root', 'core', 'Firearms', 'Weapons.'),
          entry('nested', 'core', 'Fire', 'Burning.', { parent_id: 'root' }),
        ],
      },
    })

    const rootOnly = mount(IndexEntrySearchInput, {
      props: { moduleId: 'core', rootOnly: true },
      global: { plugins: [pinia] },
    })
    await rootOnly.find('input').setValue('fire')
    expect(rootOnly.findAll('button').map((button) => button.text())).toEqual(['Firearms'])
    rootOnly.unmount()

    const excludedIds = mount(IndexEntrySearchInput, {
      props: { moduleId: 'core', excludedIds: new Set(['root']) },
      global: { plugins: [pinia] },
    })
    await excludedIds.find('input').setValue('fire')
    expect(excludedIds.findAll('button').map((button) => button.text())).toEqual(['Fire'])
    excludedIds.unmount()

    const excludedTerms = mount(IndexEntrySearchInput, {
      props: { moduleId: 'core', excludedTerms: new Set(['Fire']) },
      global: { plugins: [pinia] },
    })
    await excludedTerms.find('input').setValue('fire')
    expect(excludedTerms.findAll('button').map((button) => button.text())).toEqual(['Firearms'])
  })
})
