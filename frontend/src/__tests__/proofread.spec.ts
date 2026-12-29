import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { flushPromises, mount, shallowMount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'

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

import { useProofreadStore } from '@/stores/proofread'
import { useContentStore } from '@/stores/content'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useSystemStore } from '@/stores/system'
import RuleDetailChildren from '@/components/systems/RuleDetailChildren.vue'
import ProofreadDialog from '@/components/systems/ProofreadDialog.vue'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import { dialogStubs } from './helpers/dialogStubs'
import {
  contentSource,
  makeGameDatum,
  makeIndexEntry,
  makeRule,
} from './helpers/fakeContentSource'
import type { Module, ModulePermissions, Rule } from '@/types/domain'

const draftProofreader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.proofread': true,
}

async function seedSystem(proofread = true): Promise<void> {
  await contentSource.seedSystem({
    modules: [
      {
        id: 'mod1',
        permissions: { ...draftProofreader, 'content.proofread': proofread },
      },
    ],
  })
}

async function seedContent(): Promise<void> {
  contentSource.seedDraftContent({
    rules: [makeRule('r1'), makeRule('r2')],
    index: [makeIndexEntry('e1')],
    gameData: [makeGameDatum('gd1', { type: 'sop', name: 'Game data gd1' })],
  })
  const contentStore = useContentStore()
  await Promise.all([
    contentStore.fetchRules('sys1', 'mod1'),
    contentStore.fetchIndexEntries('sys1', 'mod1'),
    contentStore.fetchGameData('sys1', 'mod1'),
  ])
}

// ─── Store tests ──────────────────────────────────────────────────────────────

describe('useProofreadStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  describe('fetchStatus', () => {
    it('parses the threshold and status map from the response', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      contentSource.respondTo('get', '/systems/sys1/proofreads', {
        ok: true,
        data: {
          data: {
            threshold: 5,
            proofreads: { 'rule:r1': { count: 2, me: true } },
          },
        },
      })

      await proofreadStore.fetchStatus('sys1')

      const call = contentSource.calls.apiGet[contentSource.calls.apiGet.length - 1]!
      expect(call.url).toBe('/systems/sys1/proofreads')
      expect(call.config?.signal).toBeInstanceOf(AbortSignal)
      expect(proofreadStore.threshold).toBe(5)
      expect(proofreadStore.statusMap['rule:r1']).toEqual({ count: 2, me: true })
    })
  })

  describe('isDone', () => {
    it('is true when the count meets the threshold', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      proofreadStore.threshold = 3
      proofreadStore.statusMap = { 'rule:r1': { count: 3, me: false } }

      expect(proofreadStore.isDone('rule', 'r1')).toBe(true)
    })

    it('is false when the count is below the threshold', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      proofreadStore.threshold = 3
      proofreadStore.statusMap = { 'rule:r1': { count: 2, me: false } }

      expect(proofreadStore.isDone('rule', 'r1')).toBe(false)
    })

    it('keeps the same entity id separate across entity types', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      proofreadStore.threshold = 3
      proofreadStore.statusMap = {
        'rule:shared': { count: 3, me: true },
        'index_entry:shared': { count: 1, me: false },
      }

      expect(proofreadStore.countFor('rule', 'shared')).toBe(3)
      expect(proofreadStore.countFor('index_entry', 'shared')).toBe(1)
      expect(proofreadStore.isDone('rule', 'shared')).toBe(true)
      expect(proofreadStore.isDone('index_entry', 'shared')).toBe(false)
      expect(proofreadStore.hasMarked('rule', 'shared')).toBe(true)
      expect(proofreadStore.hasMarked('index_entry', 'shared')).toBe(false)
    })
  })

  describe('needsProofreading', () => {
    it('lists only rules and index entries below the threshold', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      await seedContent()

      proofreadStore.threshold = 3
      proofreadStore.statusMap = {
        'rule:r1': { count: 1, me: false },
        'rule:r2': { count: 3, me: false },
        'game_datum:gd1': { count: 0, me: false },
      }

      const entries = proofreadStore.needsProofreading
      expect(entries.map((e) => `${e.type}:${e.id}`)).toEqual(['rule:r1', 'index_entry:e1'])
    })

    it('excludes SOP and retired table, vehicle or ordnance game data', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      contentSource.seedDraftContent({
        rules: [makeRule('r1')],
        index: [makeIndexEntry('e1')],
        gameData: [
          makeGameDatum('sop1', { type: 'sop' }),
          makeGameDatum('table1', { type: 'table', content: { kind: 'matrix' } }),
          makeGameDatum('vehicle1', { type: 'vehicle' }),
          makeGameDatum('ordnance1', { type: 'ordnance' }),
        ],
      })
      const contentStore = useContentStore()
      await Promise.all([
        contentStore.fetchRules('sys1', 'mod1'),
        contentStore.fetchIndexEntries('sys1', 'mod1'),
        contentStore.fetchGameData('sys1', 'mod1'),
      ])

      expect(proofreadStore.needsProofreading.map((e) => `${e.type}:${e.id}`)).toEqual([
        'rule:r1',
        'index_entry:e1',
      ])
    })

    it('returns an empty list when everything is done', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      contentSource.seedDraftContent({ rules: [makeRule('r1')] })
      await useContentStore().fetchRules('sys1', 'mod1')

      proofreadStore.threshold = 3
      proofreadStore.statusMap = { 'rule:r1': { count: 3, me: true } }

      expect(proofreadStore.needsProofreading).toEqual([])
    })
  })

  describe('record', () => {
    it('POSTs the entity and applies the returned status', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      contentSource.respondTo('post', '/systems/sys1/proofreads', {
        ok: true,
        data: {
          data: {
            threshold: 3,
            proofreads: { 'rule:r1': { count: 1, me: true } },
          },
        },
      })

      await proofreadStore.record('rule', 'r1')

      const write = contentSource.writes('post')[0]!
      expect(write.url).toBe('/systems/sys1/proofreads')
      expect(write.body).toEqual({ entity_type: 'rule', entity_id: 'r1' })
      expect(write.config?.signal).toBeInstanceOf(AbortSignal)
      expect(proofreadStore.statusMap['rule:r1']).toEqual({ count: 1, me: true })
    })
  })

  describe('remove', () => {
    it('DELETEs the row and re-fetches the authoritative status', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      proofreadStore.statusMap = { 'rule:r1': { count: 2, me: true } }
      contentSource.respondTo('del', '/systems/sys1/proofreads/rule/r1', {
        ok: true,
        data: undefined,
      })
      contentSource.respondTo('get', '/systems/sys1/proofreads', {
        ok: true,
        data: {
          data: {
            threshold: 3,
            proofreads: { 'rule:r1': { count: 1, me: false } },
          },
        },
      })

      await proofreadStore.remove('rule', 'r1')

      const write = contentSource.writes('del')[0]!
      expect(write.url).toBe('/systems/sys1/proofreads/rule/r1')
      expect(write.config?.signal).toBeInstanceOf(AbortSignal)
      const read = contentSource.calls.apiGet[contentSource.calls.apiGet.length - 1]!
      expect(read.url).toBe('/systems/sys1/proofreads')
      expect(read.config?.signal).toBeInstanceOf(AbortSignal)
      expect(proofreadStore.statusMap['rule:r1']).toEqual({ count: 1, me: false })
    })

    it('applies the server status that drops the entry once it reaches zero', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      proofreadStore.statusMap = { 'rule:r1': { count: 1, me: true } }
      contentSource.respondTo('del', '/systems/sys1/proofreads/rule/r1', {
        ok: true,
        data: undefined,
      })
      contentSource.respondTo('get', '/systems/sys1/proofreads', {
        ok: true,
        data: {
          data: {
            threshold: 3,
            proofreads: {},
          },
        },
      })

      await proofreadStore.remove('rule', 'r1')

      expect(proofreadStore.statusMap['rule:r1']).toBeUndefined()
    })
  })

  describe('canProofread', () => {
    it('is true when any module grants content.proofread', async () => {
      await seedSystem(true)
      expect(useProofreadStore().canProofread).toBe(true)
    })

    it('is false for a plain player', async () => {
      await seedSystem(false)
      expect(useProofreadStore().canProofread).toBe(false)
    })

    it('is false when a module omits its permissions map', async () => {
      await seedSystem(true)
      const module = useSystemStore().modulesBySystem['sys1']![0]!
      module.permissions = undefined as unknown as Module['permissions']

      expect(useProofreadStore().canProofread).toBe(false)
    })
  })
})

// ─── Component gating tests ───────────────────────────────────────────────────

describe('ProofreadDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  it('lists only Rules and Index entries and exposes no SOP navigation', async () => {
    await seedSystem()
    contentSource.seedDraftContent({
      rules: [makeRule('r1', { title: 'Rule one' })],
      index: [makeIndexEntry('e1', { term: 'Index one', definition: 'Definition.' })],
      gameData: [makeGameDatum('sop1', { type: 'sop', name: 'SOP only label' })],
    })
    const contentStore = useContentStore()
    await Promise.all([
      contentStore.fetchRules('sys1', 'mod1'),
      contentStore.fetchIndexEntries('sys1', 'mod1'),
      contentStore.fetchGameData('sys1', 'mod1'),
    ])

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/systems/:systemId', name: 'system', component: { template: '<div />' } },
        {
          path: '/systems/:systemId/rule/:ruleId',
          name: 'system-rule',
          component: { template: '<div />' },
        },
      ],
    })
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')

    const wrapper = mount(ProofreadDialog, {
      props: { open: true },
      global: { plugins: [router], stubs: dialogStubs() },
    })

    expect(wrapper.text()).toContain('Rule one')
    expect(wrapper.text()).toContain('Index one')
    expect(wrapper.text()).not.toContain('SOP only label')
    expect(useProofreadStore().needsProofreading.every((e) => e.type !== 'game_datum')).toBe(true)

    const indexEntry = wrapper.findAll('button').find((b) => b.text().includes('Index one'))
    await indexEntry!.trigger('click')
    await wrapper.vm.$nextTick()

    expect(push).not.toHaveBeenCalled()
    expect(useLeftPanelStore().activeTab).toBe('index')
  })
})

describe('ProofreadToggle', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  it('reads status and removes by both entity type and entity id', async () => {
    await seedSystem()
    const proofreadStore = useProofreadStore()
    proofreadStore.threshold = 3
    proofreadStore.statusMap = {
      'rule:shared': { count: 3, me: true },
      'index_entry:shared': { count: 1, me: false },
    }
    contentSource.respondTo('del', '/systems/sys1/proofreads/rule/shared', {
      ok: true,
      data: undefined,
    })
    contentSource.respondTo('get', '/systems/sys1/proofreads', {
      ok: true,
      data: { data: { threshold: 3, proofreads: {} } },
    })

    const ruleToggle = shallowMount(ProofreadToggle, {
      props: { entityType: 'rule', entityId: 'shared' },
    })
    const entryToggle = shallowMount(ProofreadToggle, {
      props: { entityType: 'index_entry', entityId: 'shared' },
    })

    expect(ruleToggle.text()).toContain('3/3')
    expect(entryToggle.text()).toContain('1/3')

    await ruleToggle.find('button').trigger('click')
    await flushPromises()

    expect(contentSource.writes('del')[0]?.url).toBe('/systems/sys1/proofreads/rule/shared')
  })
})

describe('RuleDetailChildren proofread gating', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  async function mountChildren(rule: Rule, proofread = false) {
    await seedSystem(proofread)

    return shallowMount(RuleDetailChildren, {
      props: {
        rule,
        childrenMap: new Map<string | null, Rule[]>(),
        depth: 0,
      },
    })
  }

  it('shows the proofread toggle when the module grants content.proofread', async () => {
    const wrapper = await mountChildren(makeRule('r1'), true)

    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(true)
  })

  it('hides the proofread toggle for a plain player', async () => {
    const wrapper = await mountChildren(makeRule('r1'), false)

    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
  })

  it('shows the proofread toggle for a proofreader reading released content', async () => {
    await contentSource.seedSystem({
      modules: [
        {
          id: 'mod1',
          permissions: {
            'content.view_draft': false,
            'content.view_released': true,
            'content.proofread': true,
          },
        },
      ],
    })

    const wrapper = shallowMount(RuleDetailChildren, {
      props: {
        rule: makeRule('r1'),
        childrenMap: new Map<string | null, Rule[]>(),
        depth: 0,
      },
    })

    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(true)
  })

  it('shows the bookmark button while the module serves draft content', async () => {
    const wrapper = await mountChildren(makeRule('r1'), false)

    expect(wrapper.find('button[title="Bookmark rule"]').exists()).toBe(true)
  })

  it('shows the bookmark button for released content', async () => {
    await contentSource.seedSystem({
      modules: [
        {
          id: 'mod1',
          permissions: { 'content.view_draft': false, 'content.view_released': true },
        },
      ],
    })

    const wrapper = shallowMount(RuleDetailChildren, {
      props: {
        rule: makeRule('r1'),
        childrenMap: new Map<string | null, Rule[]>(),
        depth: 0,
      },
    })

    expect(wrapper.find('button[title="Bookmark rule"]').exists()).toBe(true)
  })
})
