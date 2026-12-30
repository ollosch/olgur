import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { flushPromises, mount, shallowMount } from '@vue/test-utils'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => (await import('./helpers/fakeContentSourceMocks')).useApiMock())

vi.mock('@/lib/http', async (importOriginal) => (await import('./helpers/fakeContentSourceMocks')).httpRequestMock(importOriginal))

vi.mock('@/stores/cacheStore', async () => (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock())

const { mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: mockToastSuccess, error: mockToastError },
}))

import { useProofreadStore } from '@/stores/proofread'
import { useContentStore } from '@/stores/content'
import { useReaderContextStore } from '@/stores/readerContext'
import RuleDetailChildren from '@/components/systems/RuleDetailChildren.vue'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import ModuleProofreadingReset from '@/components/systems/ModuleProofreadingReset.vue'
import { contentSource, makeRule } from './helpers/fakeContentSource'
import { dialogStubs } from './helpers/dialogStubs'
import type { ModulePermissions, Rule } from '@/types/domain'

const releasedProofreader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': true,
  'content.proofread': true,
}

function displaySource(mode: 'draft' | 'release'): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  useContentStore().initializeSourceMode()
}

async function seedSystem(proofread = true): Promise<void> {
  await contentSource.seedSystem({
    modules: [
      {
        id: 'mod1',
        permissions: { ...releasedProofreader, 'content.proofread': proofread },
      },
    ],
  })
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

  describe('record', () => {
    it('records a Table Game datum mark by its stable entity id', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      contentSource.respondTo('post', '/systems/sys1/proofreads', {
        ok: true,
        data: {
          data: {
            threshold: 3,
            proofreads: { 'game_datum:table-ambush': { count: 1, me: true } },
          },
        },
      })

      await proofreadStore.record('game_datum', 'table-ambush')

      const write = contentSource.writes('post')[0]!
      expect(write.url).toBe('/systems/sys1/proofreads')
      expect(write.body).toEqual({ entity_type: 'game_datum', entity_id: 'table-ambush' })
      expect(proofreadStore.countFor('game_datum', 'table-ambush')).toBe(1)
      expect(proofreadStore.hasMarked('game_datum', 'table-ambush')).toBe(true)
    })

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

  describe('resetModule', () => {
    it('DELETEs the module proofreads and re-fetches the status', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      proofreadStore.statusMap = { 'rule:r1': { count: 2, me: true } }
      contentSource.respondTo('del', '/systems/sys1/modules/mod1/proofreads', {
        ok: true,
        data: undefined,
      })
      contentSource.respondTo('get', '/systems/sys1/proofreads', {
        ok: true,
        data: {
          data: {
            threshold: 4,
            proofreads: {},
          },
        },
      })

      const result = await proofreadStore.resetModule('sys1', 'mod1')

      expect(result).toEqual({ ok: true, data: undefined })
      const write = contentSource.writes('del')[0]!
      expect(write.url).toBe('/systems/sys1/modules/mod1/proofreads')
      expect(write.config?.signal).toBeInstanceOf(AbortSignal)
      const read = contentSource.calls.apiGet[contentSource.calls.apiGet.length - 1]!
      expect(read.url).toBe('/systems/sys1/proofreads')
      expect(read.config?.signal).toBeInstanceOf(AbortSignal)
      expect(proofreadStore.threshold).toBe(4)
      expect(proofreadStore.statusMap).toEqual({})
    })

    it('returns the failure and keeps the status when the reset fails', async () => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      proofreadStore.statusMap = { 'rule:r1': { count: 2, me: true } }
      contentSource.respondTo('del', '/systems/sys1/modules/mod1/proofreads', {
        ok: false,
        errors: { form: 'Forbidden.' },
      })

      const result = await proofreadStore.resetModule('sys1', 'mod1')

      expect(result).toEqual({ ok: false, errors: { form: 'Forbidden.' } })
      expect(contentSource.calls.apiGet).toHaveLength(0)
      expect(proofreadStore.statusMap['rule:r1']).toEqual({ count: 2, me: true })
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
})

// ─── Component apperance and actions ─────────────────────────────────────────

describe('ProofreadToggle', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  it('shows only a checkmark and the raw integer count', async () => {
    await seedSystem()
    const proofreadStore = useProofreadStore()
    proofreadStore.threshold = 3
    proofreadStore.statusMap = { 'rule:r1': { count: 2, me: false } }

    const wrapper = mount(ProofreadToggle, {
      props: { entityType: 'rule', entityId: 'r1' },
    })

    expect(wrapper.find('svg').exists()).toBe(true)
    expect(wrapper.text()).toBe('2')
    expect(wrapper.text()).not.toContain('/')
    expect(wrapper.text()).not.toContain('Mark')
    expect(wrapper.text()).not.toContain('Remove')
  })

  it('exposes an accessible add label and POSTs when unmarked', async () => {
    await seedSystem()
    const proofreadStore = useProofreadStore()
    proofreadStore.threshold = 3
    contentSource.respondTo('post', '/systems/sys1/proofreads', {
      ok: true,
      data: {
        data: {
          threshold: 3,
          proofreads: { 'rule:r1': { count: 1, me: true } },
        },
      },
    })

    const wrapper = shallowMount(ProofreadToggle, {
      props: { entityType: 'rule', entityId: 'r1' },
    })
    const button = wrapper.find('button')

    expect(button.attributes('aria-label')).toBe('Add proofread mark')
    expect(button.attributes('title')).toBe('Add proofread mark')
    expect(button.attributes('aria-pressed')).toBe('false')
    expect(wrapper.text()).toBe('0')

    await button.trigger('click')
    await flushPromises()

    expect(contentSource.writes('post')[0]?.body).toEqual({
      entity_type: 'rule',
      entity_id: 'r1',
    })
    expect(proofreadStore.statusMap['rule:r1']).toEqual({ count: 1, me: true })
  })

  it('exposes an accessible remove label and DELETEs when marked', async () => {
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

    expect(ruleToggle.find('button').attributes('aria-label')).toBe('Remove proofread mark')
    expect(ruleToggle.find('button').attributes('aria-pressed')).toBe('true')
    expect(ruleToggle.text()).toBe('3')
    expect(entryToggle.text()).toBe('1')

    await ruleToggle.find('button').trigger('click')
    await flushPromises()

    expect(contentSource.writes('del')[0]?.url).toBe('/systems/sys1/proofreads/rule/shared')
  })

  it.each([
    [0, 'red', 'text-red-500'],
    [2, 'yellow', 'text-yellow-500'],
    [3, 'yellow', 'text-yellow-500'],
    [4, 'green', 'text-green-500'],
  ])(
    'colors count %i against threshold 4 as %s',
    async (count, band, colorClass) => {
      await seedSystem()
      const proofreadStore = useProofreadStore()
      proofreadStore.threshold = 4
      proofreadStore.statusMap = { 'rule:r1': { count, me: false } }

      const wrapper = shallowMount(ProofreadToggle, {
        props: { entityType: 'rule', entityId: 'r1' },
      })
      const button = wrapper.find('button')
      const countLabel = wrapper.find('span')

      expect(button.attributes('data-proofread-band')).toBe(band)
      expect(countLabel.classes()).toContain(colorClass)
      expect(button.classes()).not.toContain(colorClass)
    },
  )
})

// ─── Module proofreading reset component ─────────────────────────────────────

describe('ModuleProofreadingReset', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    mockToastSuccess.mockReset()
    mockToastError.mockReset()
  })

  async function mountReset() {
    await contentSource.seedSystem({
      permissions: { 'system.manage': true },
      modules: [{ id: 'mod1', name: 'Core' }],
    })

    return mount(ModuleProofreadingReset, {
      props: { systemId: 'sys1', moduleId: 'mod1', moduleName: 'Core' },
      global: { stubs: dialogStubs() },
    })
  }

  it('requires confirmation naming the module and explaining the reset', async () => {
    const wrapper = await mountReset()

    expect(wrapper.find('[data-test="reset-proofreading-dialog"]').exists()).toBe(false)

    await wrapper.find('[data-test="reset-proofreading"]').trigger('click')

    const dialog = wrapper.find('[data-test="reset-proofreading-dialog"]')
    expect(dialog.exists()).toBe(true)
    expect(dialog.text()).toContain('Core')
    expect(dialog.text()).toContain('clears all review marks')
  })

  it('does nothing on cancel', async () => {
    const wrapper = await mountReset()

    await wrapper.find('[data-test="reset-proofreading"]').trigger('click')
    await wrapper.find('[data-test="reset-proofreading-cancel"]').trigger('click')

    expect(wrapper.find('[data-test="reset-proofreading-dialog"]').exists()).toBe(false)
    expect(contentSource.writes('del')).toHaveLength(0)
    expect(mockToastSuccess).not.toHaveBeenCalled()
  })

  it('resets on confirm, refreshes status, and shows a success toast', async () => {
    const wrapper = await mountReset()
    const proofreadStore = useProofreadStore()
    proofreadStore.statusMap = { 'rule:r1': { count: 2, me: true } }
    contentSource.respondTo('del', '/systems/sys1/modules/mod1/proofreads', {
      ok: true,
      data: undefined,
    })
    contentSource.respondTo('get', '/systems/sys1/proofreads', {
      ok: true,
      data: { data: { threshold: 3, proofreads: {} } },
    })

    await wrapper.find('[data-test="reset-proofreading"]').trigger('click')
    await wrapper.find('[data-test="reset-proofreading-confirm"]').trigger('click')
    await flushPromises()

    expect(contentSource.writes('del')[0]?.url).toBe('/systems/sys1/modules/mod1/proofreads')
    expect(contentSource.calls.apiGet[contentSource.calls.apiGet.length - 1]?.url).toBe(
      '/systems/sys1/proofreads',
    )
    expect(proofreadStore.statusMap).toEqual({})
    expect(mockToastSuccess).toHaveBeenCalledWith('Proofreading reset for Core.')
    expect(wrapper.find('[data-test="reset-proofreading-dialog"]').exists()).toBe(false)
  })

  it('shows a failure toast and keeps the dialog when reset returns a failure', async () => {
    const wrapper = await mountReset()
    const proofreadStore = useProofreadStore()
    proofreadStore.statusMap = { 'rule:r1': { count: 2, me: true } }
    contentSource.respondTo('del', '/systems/sys1/modules/mod1/proofreads', {
      ok: false,
      errors: { form: 'Forbidden.' },
    })

    await wrapper.find('[data-test="reset-proofreading"]').trigger('click')
    await wrapper.find('[data-test="reset-proofreading-confirm"]').trigger('click')
    await flushPromises()

    expect(mockToastError).toHaveBeenCalledWith('Could not reset proofreading.')
    expect(mockToastSuccess).not.toHaveBeenCalled()
    expect(proofreadStore.statusMap['rule:r1']).toEqual({ count: 2, me: true })
    expect(wrapper.find('[data-test="reset-proofreading-dialog"]').exists()).toBe(true)
  })

  it('shows a failure toast when the reset request throws', async () => {
    const wrapper = await mountReset()
    contentSource.respondTo(
      'del',
      '/systems/sys1/modules/mod1/proofreads',
      new Error('Network error'),
    )

    await wrapper.find('[data-test="reset-proofreading"]').trigger('click')
    await wrapper.find('[data-test="reset-proofreading-confirm"]').trigger('click')
    await flushPromises()

    expect(mockToastError).toHaveBeenCalledWith('Could not reset proofreading.')
    expect(mockToastSuccess).not.toHaveBeenCalled()
  })
})

// ─── Component gating tests ───────────────────────────────────────────────────

describe('RuleDetailChildren proofread gating', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  async function mountChildren(rule: Rule, proofread = false, mode: 'draft' | 'release' = 'release') {
    await seedSystem(proofread)
    displaySource(mode)

    return shallowMount(RuleDetailChildren, {
      props: {
        rule,
        childrenMap: new Map<string | null, Rule[]>(),
        depth: 0,
      },
    })
  }

  it('shows the proofread toggle for Released content when the module grants content.proofread', async () => {
    const wrapper = await mountChildren(makeRule('r1'), true, 'release')

    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(true)
  })

  it('hides the proofread toggle in Draft view even when proofreading is granted', async () => {
    const wrapper = await mountChildren(makeRule('r1'), true, 'draft')

    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
  })

  it('hides the proofread toggle for a plain player', async () => {
    const wrapper = await mountChildren(makeRule('r1'), false, 'release')

    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
  })

  it('shows the proofread toggle for parent and child Rules independently', async () => {
    const parent = makeRule('parent', { parent_id: null })
    const child = makeRule('child', { parent_id: parent.id })

    const parentWrapper = await mountChildren(parent, true, 'release')
    const childWrapper = await mountChildren(child, true, 'release')

    expect(parentWrapper.findComponent(ProofreadToggle).exists()).toBe(true)
    expect(childWrapper.findComponent(ProofreadToggle).exists()).toBe(true)
  })

  it('shows the bookmark button while the module serves draft content', async () => {
    await seedSystem(false)
    displaySource('draft')
    const wrapper = shallowMount(RuleDetailChildren, {
      props: {
        rule: makeRule('r1'),
        childrenMap: new Map<string | null, Rule[]>(),
        depth: 0,
      },
    })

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
