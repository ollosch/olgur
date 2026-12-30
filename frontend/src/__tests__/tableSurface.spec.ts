import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.mock('vue-sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('@/composables/useApi', async () => (await import('./helpers/fakeContentSourceMocks')).useApiMock())

vi.mock('@/lib/http', async (importOriginal) => (await import('./helpers/fakeContentSourceMocks')).httpRequestMock(importOriginal))

vi.mock('@/stores/cacheStore', async () => (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock())

import TableSurface from '@/tools/table/components/TableSurface.vue'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import SystemView from '@/views/SystemView.vue'
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useMembershipStore } from '@/stores/membership'
import { useProofreadStore } from '@/stores/proofread'
import { useReaderContextStore } from '@/stores/readerContext'
import { useOnline } from '@/composables/useOnline'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'
import {
  contentSource,
  makeGameDatum,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import type { GameDatum } from '@/types/domain'
import type { TableDocument } from '@/tools/table/types'
const ambushContent: TableDocument = {
  title: 'A11.4 Ambush',
  notes: [],
  buckets: [{ id: 'drm', label: 'DRM', type: 'additive' }],
  blocks: [
    {
      id: 'drm',
      kind: 'modifier_list',
      title: '< enemy dr by at least 3 (by at least 2 if non-illuminated ATTACKER at night)',
      columns: [
        { field: 'value', label: 'drm' },
        { field: 'label', label: 'Cause' },
      ],
      entries: [
        {
          id: 'cavalry',
          label: 'Cavalry, vehicle, pillbox',
          value: '+2',
          bucket: 'drm',
          amount: 2,
        },
        { id: 'leadership', label: 'Leadership if not alone', value: '+x' },
        {
          id: 'concealed',
          label: 'Concealed',
          value: '-2',
          bucket: 'drm',
          amount: -2,
        },
      ],
    },
  ],
}

const iftContent: TableDocument = {
  title: '[color:red]A7[/color] INFANTRY FIRE TABLE (IFT)',
  notes: [
    {
      id: 'flame-ft',
      marker: '•',
      text: 'Original FT DR causes P. Flame creation ({{L:A.7.2.3#A7.23}}); DR + EC ≥ Kindling # = Flame.',
      style: 'red',
    },
    {
      id: 'wooden-rubble',
      marker: '•',
      text: 'Original HE Effects DR ≥ 70mm causes P. wooden rubble creation; dr ≤ Original KIA #.',
    },
    {
      id: 'at-mine-immobilized',
      marker: '‡',
      text: 'A-T Mine Attack DR immobilizes AFV*, or eliminates ★ vehicle.',
      style: 'orange',
    },
    { id: 'fn-a', marker: 'a', text: 'Not applicable to ordnance' },
    { id: 'fn-f', marker: 'f', text: 'FFMO/FFNAM not allowed' },
    { id: 'canister-firepower', text: 'C# = Canister Firepower' },
  ],
  buckets: [
    { id: 'drm', label: 'DRM', type: 'additive' },
    { id: 'fp', label: 'FP', type: 'multiplicative' },
  ],
  blocks: [
    {
      id: 'matrix',
      kind: 'grid',
      title: 'A7 INFANTRY FIRE TABLE (IFT)',
      columns: ['fp1', 'fp2', 'fp4', 'fp6', 'fp8', 'fp12', 'fp16', 'fp20', 'fp24', 'fp30', 'fp36'],
      header: [
        {
          label: '',
          cells: [
            { col: 'fp1', value: 'Backblast' },
            { col: 'fp12', value: 'PFk' },
          ],
        },
        {
          label: '',
          cells: [
            { col: 'fp1', value: 'dr' },
            { col: 'fp12', value: 'C37' },
            { col: 'fp16', value: 'PF' },
            { col: 'fp36', value: 'A-T Mine', style: 'orange' },
          ],
        },
        {
          label: '',
          cells: [
            { col: 'fp1', value: 'ATR' },
            { col: 'fp4', value: 'MOL' },
            { col: 'fp6', value: 'A-P Minefields', span: 3 },
            { col: 'fp16', value: 'sN' },
            { col: 'fp20', value: 'C75' },
            { col: 'fp24', value: 'C105' },
            { col: 'fp30', value: 'DC' },
            { col: 'fp36', value: 'Set DC', style: 'orange' },
          ],
        },
        {
          label: 'DR/FP',
          cells: [
            { col: 'fp1', value: '1/20' },
            { col: 'fp2', value: '2/30' },
            { col: 'fp4', value: '4/37' },
            { col: 'fp6', value: '6/50' },
            { col: 'fp8', value: '8/60' },
            { col: 'fp12', value: '12/70' },
            { col: 'fp16', value: '16/80' },
            { col: 'fp20', value: '20/100' },
            { col: 'fp24', value: '24/120' },
            { col: 'fp30', value: '30/150' },
            { col: 'fp36', value: '36+/200+' },
          ],
        },
        {
          label: '★Vehicle',
          cells: [
            { col: 'fp1', value: '3' },
            { col: 'fp2', value: '4' },
            { col: 'fp4', value: '5' },
            { col: 'fp6', value: '6' },
            { col: 'fp8', value: '7' },
            { col: 'fp12', value: '8' },
            { col: 'fp16', value: '9' },
            { col: 'fp20', value: '10' },
            { col: 'fp24', value: '11' },
            { col: 'fp30', value: '12' },
            { col: 'fp36', value: '13' },
          ],
        },
      ],
      rows: [
        {
          id: 'dr-le-0',
          label: '≤ 0',
          cells: [
            '1KIA',
            '2KIA',
            '2KIA',
            '3KIA',
            '3KIA',
            '3KIA',
            '4KIA',
            '4KIA',
            '5KIA',
            '6KIA',
            '7KIA',
          ],
        },
        {
          id: 'dr-2',
          label: '2',
          cells: [
            '1MC',
            { value: 'K/1', refs: ['flame-ft'] },
            { value: 'K/2', refs: ['flame-ft'] },
            { value: '1KIA', refs: ['wooden-rubble', 'flame-ft'] },
            { value: '1KIA', refs: ['wooden-rubble', 'flame-ft'] },
            { value: '1KIA', refs: ['wooden-rubble', 'flame-ft'] },
            { value: '2KIA', refs: ['wooden-rubble', 'flame-ft'] },
            { value: '2KIA', refs: ['wooden-rubble', 'flame-ft'] },
            { value: '3KIA', refs: ['wooden-rubble', 'flame-ft'] },
            { value: '4KIA', refs: ['wooden-rubble', 'flame-ft'] },
            {
              value: '5KIA',
              refs: ['wooden-rubble', 'flame-ft', 'at-mine-immobilized'],
            },
          ],
        },
        {
          id: 'dr-ge-15',
          label: '≥ 15',
          cells: [
            '—',
            '—',
            '—',
            '—',
            '—',
            '—',
            '—',
            '—',
            '—',
            '—',
            { value: 'PTC', refs: ['at-mine-immobilized'] },
          ],
        },
      ],
    },
    {
      id: 'fp-modifiers',
      kind: 'modifier_list',
      title: 'IFT FP MODIFIERS',
      columns: [
        { field: 'label', label: 'Modifier' },
        { field: 'value', label: 'FP' },
      ],
      entries: [
        {
          id: 'area-fire',
          label: 'Area Fire ({{L:A.7.2.3#A7.23}}); each',
          value: '×1/2',
          refs: ['fn-a'],
          bucket: 'fp',
          factor: { numerator: 1, denominator: 2 },
        },
        {
          id: 'area-fire-pinned',
          label: '• By Pinned firer',
          value: '×1/2',
          refs: ['fn-f'],
          bucket: 'fp',
          factor: { numerator: 1, denominator: 2 },
        },
      ],
    },
    {
      id: 'drm',
      kind: 'modifier_list',
      title: 'IFT DRM',
      columns: [
        { field: 'label', label: 'Modifier' },
        { field: 'value', label: 'DRM' },
      ],
      entries: [
        {
          id: 'vs-bicyclist',
          label: 'vs Bicyclist ({{L:A.7.2.3#A7.23}})',
          value: '-1',
          refs: ['fn-a'],
          bucket: 'drm',
          amount: -1,
        },
        { id: 'thrown-dc', label: 'Thrown DC', value: '(+3 vs Thrower) +2', refs: ['fn-f'] },
      ],
    },
  ],
}

function makeAmbushDatum(id = 'table-ambush'): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'table',
    slug: 'ambush',
    name: 'A11.4 Ambush',
    content: ambushContent as unknown as Record<string, unknown>,
  })
}

function makeIftDatum(id = 'table-ift'): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'table',
    slug: 'ift',
    name: 'A7 Infantry Fire Table (IFT)',
    content: iftContent as unknown as Record<string, unknown>,
  })
}

function mountSurface(options: { pinia?: Pinia; open?: boolean; table?: GameDatum } = {}) {
  const pinia = options.pinia ?? createPinia()
  setActivePinia(pinia)
  const open = ref(options.open ?? true)
  const table = ref(options.table ?? makeAmbushDatum())

  const wrapper = mount(
    defineComponent({
      components: { TableSurface },
      setup: () => ({ open, table }),
      template: `<TableSurface :table="table" :open="open" @close="open = false" />`,
    }),
    {
      global: {
        plugins: [pinia],
        stubs: { ...dialogStubs() },
      },
    },
  )
  return { wrapper, open, table, pinia }
}

describe('TableSurface', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('docks as a right panel on large screens and closes from its control', async () => {
    installViewportMatchMedia(1600)
    const { wrapper, open } = mountSurface()

    const panel = wrapper.find('[data-test="table-panel"]')
    expect(wrapper.find('[data-test="table-modal"]').exists()).toBe(false)
    expect(panel.find('[data-test="table-panel-title"]').text()).toBe('A11.4 Ambush')
    expect(panel.text()).toContain('Cavalry, vehicle, pillbox')
    expect(panel.text()).toContain('+2')
    expect(panel.findAll('input, select, textarea, [role="checkbox"]')).toHaveLength(1)

    await panel.find('[data-test="table-panel-close"]').trigger('click')
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)
  })

  it('merges the title and pin/close controls into the document title row', () => {
    installViewportMatchMedia(1600)
    const { wrapper } = mountSurface()

    const panel = wrapper.find('[data-test="table-panel"]')
    const header = panel.find('[data-test="table-panel-header"]')
    expect(header.find('[data-test="table-panel-title"]').text()).toBe('A11.4 Ambush')
    expect(header.find('[data-table-title]').text()).toBe('A11.4 Ambush')
    expect(header.find('[data-test="table-panel-pin"]').exists()).toBe(true)
    expect(header.find('[data-test="table-panel-close"]').exists()).toBe(true)
    expect(header.find('[data-test="table-picker-input"]').exists()).toBe(true)
    expect(panel.findAll('[data-test="table-panel-header"]')).toHaveLength(1)
    expect(panel.findAll('[data-table-title]')).toHaveLength(1)
  })

  it('keeps the title accessible and pin/close reachable at a narrow docked width', () => {
    installViewportMatchMedia(280)
    localStorage.setItem('settings.rightPanelPinned', 'true')
    const { wrapper } = mountSurface()
    const header = wrapper.find('[data-test="table-panel-header"]')

    expect(header.find('[data-test="table-panel-title"]').text()).toBe('A11.4 Ambush')
    expect(header.find('[data-table-title]').text()).toBe('A11.4 Ambush')
    expect(header.find('[data-test="table-picker-input"]').exists()).toBe(true)
    for (const control of ['table-panel-pin', 'table-panel-close']) {
      const element = header.find(`[data-test="${control}"]`)
      expect(element.attributes('aria-label')).toBeTruthy()
    }
  })

  it('opens as a full-screen modal on small screens and reports dialog close', async () => {
    installViewportMatchMedia(900)
    const { wrapper, open } = mountSurface()

    const modal = wrapper.find('[data-test="table-modal"]')
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)
    expect(modal.text()).toContain('A11.4 Ambush')

    wrapper.findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)
    await nextTick()
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="table-modal"]').exists()).toBe(false)
  })

  it('updates when switching generic table records', async () => {
    installViewportMatchMedia(1600)
    const { wrapper, table } = mountSurface({ table: makeAmbushDatum() })

    let panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.find('[data-table-title]').text()).toBe('A11.4 Ambush')
    expect(panel.findAll('[data-table-block]').map((block) => block.attributes('data-block-id'))).toEqual([
      'drm',
    ])

    const ambushToggle = panel.find('[data-entry-id="cavalry"] [data-entry-toggle]')
    await ambushToggle.trigger('click')
    expect(panel.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('+2')

    table.value = makeIftDatum()
    await nextTick()
    panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.find('[data-table-title]').text()).toBe('A7 INFANTRY FIRE TABLE (IFT)')
    expect(panel.findAll('[data-table-block]').map((block) => block.attributes('data-block-id'))).toEqual([
      'matrix',
      'fp-modifiers',
      'drm',
    ])
    expect(panel.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')
    expect(panel.find('[data-bucket-id="fp"] [data-bucket-total]').exists()).toBe(false)
  })
})

describe('SystemView minimal table surface', () => {
  beforeEach(() => {
    localStorage.clear()
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens the imported Ambush table directly from the Tables toolbar, remembers it, and closes it', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    useMembershipStore().setMembership('sys1', makeMembership('sys1', {}))
    const permissions = {
      'content.view_draft': true,
      'content.view_released': false,
    }
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [{ id: 'core', isCore: true, sortOrder: 0, permissions }],
    })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [makeRule('core-1', { module_id: 'core', number: '1.1', title: 'Rule 1.1', content: '' })],
      gameData: [makeAmbushDatum()],
    })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId',
          name: 'system',
          component: SystemView,
          children: [
            {
              path: 'rule/:ruleId',
              name: 'system-rule',
              component: { template: '<div />' },
            },
          ],
        },
      ],
    })
    await router.push('/systems/sys1')
    await router.isReady()

    const wrapper = mount(
      defineComponent({
        template: '<router-view />',
      }),
      {
        global: {
          plugins: [pinia, router],
          stubs: {
            ...dialogStubs(),
            LeftPanelContent: true,
          },
        },
      },
    )
    await flushPromises()

    expect(useContentStore().activeTables.map((table) => table.slug)).toEqual(['ambush'])
    expect(wrapper.find('[data-test="tables-toc"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="table-open"]').exists()).toBe(false)

    const button = wrapper.find('[data-test="tables-toolbar-button"]')
    expect(button.attributes('title')).toBe('Tables')

    await button.trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="table-picker-dialog"]').exists()).toBe(false)
    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ambush')
    expect(button.attributes('aria-pressed')).toBe('true')
    let panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.find('[data-table-title]').text()).toBe('A11.4 Ambush')
    expect(panel.text()).toContain('Cavalry, vehicle, pillbox')
    expect(panel.text()).toContain('+x')
    const ambushSummary = panel.find('[data-table-summary]')
    expect(ambushSummary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')
    const cavalryToggle = panel.find('[data-entry-id="cavalry"] [data-entry-toggle]')
    expect(cavalryToggle.attributes('aria-pressed')).toBe('false')
    await cavalryToggle.trigger('click')
    expect(cavalryToggle.attributes('aria-pressed')).toBe('true')
    expect(ambushSummary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('+2')
    expect(panel.find('[data-entry-id="leadership"] [data-entry-toggle]').exists()).toBe(false)
    let pickerInput = panel.find('[data-test="table-picker-input"]')
    expect((pickerInput.element as HTMLInputElement).value).toBe('A11.4 Ambush')

    await panel.find('[data-test="table-panel-close"]').trigger('click')
    await flushPromises()
    expect(useGameDataPanelStore().tableOpen).toBe(false)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ambush')
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)

    await button.trigger('click')
    await flushPromises()
    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(button.attributes('aria-pressed')).toBe('true')
    panel = wrapper.find('[data-test="table-panel"]')
    pickerInput = panel.find('[data-test="table-picker-input"]')
    expect((pickerInput.element as HTMLInputElement).value).toBe('A11.4 Ambush')
    expect(panel.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')
    expect(panel.find('[data-entry-id="cavalry"] [data-entry-toggle]').attributes('aria-pressed')).toBe(
      'false',
    )

    await button.trigger('click')
    await flushPromises()
    expect(useGameDataPanelStore().tableOpen).toBe(false)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ambush')
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)

    await button.trigger('click')
    await flushPromises()
    expect(useGameDataPanelStore().tableOpen).toBe(true)
    wrapper.unmount()
    expect(useGameDataPanelStore().tableOpen).toBe(false)
    expect(useGameDataPanelStore().selectedTableId).toBeNull()
  })

  it('switches to the imported IFT from the inline Table picker with its matrix, notes, and separate modifier groups', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    useMembershipStore().setMembership('sys1', makeMembership('sys1', {}))
    const permissions = {
      'content.view_draft': true,
      'content.view_released': false,
    }
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [{ id: 'core', isCore: true, sortOrder: 0, permissions }],
    })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [
        makeRule('core-ift-rule', {
          module_id: 'core',
          number: 'A.7.2.3',
          title: 'Area Fire',
          content: '',
        }),
      ],
      gameData: [makeAmbushDatum(), makeIftDatum()],
    })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId',
          name: 'system',
          component: SystemView,
          children: [
            {
              path: 'rule/:ruleId',
              name: 'system-rule',
              component: { template: '<div />' },
            },
          ],
        },
      ],
    })
    await router.push('/systems/sys1')
    await router.isReady()

    const wrapper = mount(
      defineComponent({
        template: '<router-view />',
      }),
      {
        global: {
          plugins: [pinia, router],
          stubs: {
            ...dialogStubs(),
            LeftPanelContent: true,
          },
        },
      },
    )
    await flushPromises()

    expect(useContentStore().activeTables.map((table) => table.slug)).toEqual(['ambush', 'ift'])

    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ambush')

    const pickerInput = wrapper.find('[data-test="table-picker-input"]')
    expect((pickerInput.element as HTMLInputElement).value).toBe('A11.4 Ambush')
    await pickerInput.trigger('focus')
    await pickerInput.setValue('inf')
    await nextTick()
    const items = wrapper.findAll('[data-test="table-picker-option"]')
    expect(items).toHaveLength(1)
    expect(items[0]!.attributes('data-table-slug')).toBe('ift')
    await items[0]!.trigger('click')
    await flushPromises()

    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ift')
    const panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.find('[data-test="table-panel-title"]').text()).toBe(
      'A7 Infantry Fire Table (IFT)',
    )
    expect(panel.find('[data-table-title]').text()).toBe('A7 INFANTRY FIRE TABLE (IFT)')
    const closedPickerInput = panel.find('[data-test="table-picker-input"]')
    expect((closedPickerInput.element as HTMLInputElement).value).toBe(
      'A7 Infantry Fire Table (IFT)',
    )
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)

    const matrix = panel.find('[data-table-block][data-block-id="matrix"]')
    expect(matrix.attributes('data-block-kind')).toBe('grid')

    const headerRows = matrix.findAll('thead tr[data-grid-header-row]')
    expect(headerRows).toHaveLength(5)

    // Sparse annotation rows insert empty filler cells so cells stay aligned to their column ids.
    const firstHeaderSlots = headerRows[0]!.findAll('th[data-grid-col]')
    expect(firstHeaderSlots.map((slot) => slot.attributes('data-grid-col'))).toEqual([
      'fp1',
      'fp2',
      'fp4',
      'fp6',
      'fp8',
      'fp12',
      'fp16',
      'fp20',
      'fp24',
      'fp30',
      'fp36',
    ])
    expect(firstHeaderSlots[0]!.attributes('data-grid-header-filler')).toBeUndefined()
    expect(firstHeaderSlots[0]!.text()).toBe('Backblast')
    for (const slot of firstHeaderSlots.slice(1, 5)) {
      expect(slot.attributes('data-grid-header-filler')).toBeDefined()
    }
    expect(firstHeaderSlots[5]!.attributes('data-grid-header-filler')).toBeUndefined()
    expect(firstHeaderSlots[5]!.text()).toBe('PFk')
    for (const slot of firstHeaderSlots.slice(6)) {
      expect(slot.attributes('data-grid-header-filler')).toBeDefined()
    }

    const minefieldsRowSlots = headerRows[2]!.findAll('th[data-grid-col]')
    expect(minefieldsRowSlots.map((slot) => slot.attributes('data-grid-col'))).toEqual([
      'fp1',
      'fp2',
      'fp4',
      'fp6',
      'fp16',
      'fp20',
      'fp24',
      'fp30',
      'fp36',
    ])
    expect(minefieldsRowSlots[1]!.attributes('data-grid-header-filler')).toBeDefined()
    expect(
      minefieldsRowSlots.reduce(
        (total, slot) => total + Number(slot.attributes('colspan') ?? 1),
        0,
      ),
    ).toBe(11)
    const minefields = headerRows[2]!.find('th[data-grid-col="fp6"]')
    expect(minefields.attributes('colspan')).toBe('3')
    expect(minefields.attributes('data-grid-span')).toBe('3')
    expect(minefields.text()).toBe('A-P Minefields')

    const row2 = matrix.find('tr[data-grid-row][data-grid-row-id="dr-2"]')
    expect(row2.find('[data-grid-row-label]').text()).toBe('2')
    const row2Fp6 = row2.find('td[data-grid-col="fp6"]')
    expect(row2Fp6.text()).toContain('1KIA')
    expect(row2Fp6.find('[data-table-note-ref="flame-ft"]').text()).toBe('•')
    expect(row2Fp6.find('[data-table-note-ref="flame-ft"]').text()).toBe('•')
    expect(matrix.find('tr[data-grid-row-id="dr-ge-15"] [data-grid-row-label]').text()).toBe(
      '≥ 15',
    )

    const notes = panel.find('[data-table-notes]')
    expect(notes.find('[data-note-id="flame-ft"]').text()).toContain('Original FT DR')
    expect(notes.find('[data-note-id="fn-a"]').text()).toContain('Not applicable to ordnance')
    expect(notes.find('[data-note-id="canister-firepower"] [data-table-note-marker]').exists()).toBe(
      false,
    )

    const blocks = panel.findAll('[data-table-block]')
    expect(blocks.map((block) => block.attributes('data-block-id'))).toEqual([
      'matrix',
      'fp-modifiers',
      'drm',
    ])
    expect(panel.find('[data-block-id="fp-modifiers"] [data-table-block-title]').text()).toBe(
      'IFT FP MODIFIERS',
    )
    expect(
      panel.find('[data-block-id="fp-modifiers"] [data-entry-id="area-fire"] [data-entry-value]').text(),
    ).toBe('×1/2')
    expect(
      panel.find('[data-block-id="fp-modifiers"] [data-entry-id="area-fire"] [data-table-note-ref="fn-a"]').text(),
    ).toBe('a')
    expect(panel.find('[data-block-id="drm"] [data-table-block-title]').text()).toBe('IFT DRM')
    expect(
      panel.find('[data-block-id="drm"] [data-entry-id="thrown-dc"] [data-entry-value]').text(),
    ).toBe('(+3 vs Thrower) +2')

    const summary = panel.find('[data-table-summary]')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')
    expect(summary.find('[data-bucket-id="fp"] [data-bucket-total]').exists()).toBe(false)
    const areaFireToggle = panel.find(
      '[data-block-id="fp-modifiers"] [data-entry-id="area-fire"] [data-entry-toggle]',
    )
    await areaFireToggle.trigger('click')
    expect(areaFireToggle.attributes('aria-pressed')).toBe('true')
    expect(summary.find('[data-bucket-id="fp"] [data-bucket-total]').text()).toBe('×1/2')
    expect(
      panel.find(
        '[data-block-id="fp-modifiers"] [data-entry-id="area-fire"] [data-entry-label] a[data-rule-number="A.7.2.3"]',
      ).exists(),
    ).toBe(true)
    const vsBicyclistToggle = panel.find(
      '[data-block-id="drm"] [data-entry-id="vs-bicyclist"] [data-entry-toggle]',
    )
    await vsBicyclistToggle.trigger('click')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('-1')
    expect(
      panel.find('[data-block-id="drm"] [data-entry-id="thrown-dc"] [data-entry-toggle]').exists(),
    ).toBe(false)
    await summary.find('[data-table-clear]').trigger('click')
    expect(areaFireToggle.attributes('aria-pressed')).toBe('false')
    expect(vsBicyclistToggle.attributes('aria-pressed')).toBe('false')
    expect(summary.find('[data-bucket-id="fp"] [data-bucket-total]').exists()).toBe(false)
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')

    const links = panel.findAll('a[data-rule-number="A.7.2.3"]')
    expect(links.length).toBeGreaterThanOrEqual(3)
    for (const link of links) {
      expect(link.attributes('data-rule-state')).toBe('active')
      expect(link.element.closest('[data-rule-context="core"]')).not.toBeNull()
    }

    await row2.find('[data-grid-row-label]').trigger('click')
    expect(row2.attributes('data-grid-row-selected')).toBe('true')
    expect(row2.find('td[data-grid-col="fp6"]').attributes('data-grid-row-selected')).toBe('true')

    expect(panel.findAll('input, select, textarea, [role="checkbox"]')).toHaveLength(1)

    contentSource.seedDraftKind({
      moduleId: 'core',
      kind: 'game-data',
      items: [makeAmbushDatum()],
    })
    await useContentStore().fetchGameData('sys1', 'core')
    await flushPromises()
    expect(useGameDataPanelStore().tableOpen).toBe(false)
    expect(useGameDataPanelStore().selectedTableId).toBeNull()
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('uses one shared tool surface and replaces SOP with a table and back', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    useMembershipStore().setMembership('sys1', makeMembership('sys1', {}))
    const permissions = {
      'content.view_draft': true,
      'content.view_released': false,
    }
    const sopDatum = makeGameDatum('sop-1', {
      module_id: 'core',
      type: 'sop',
      slug: 'asop',
      name: 'Portable Sequence of Play',
      content: { title: 'Portable Sequence of Play', phases: [] },
    })
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [{ id: 'core', isCore: true, sortOrder: 0, permissions }],
    })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [makeRule('core-1', { module_id: 'core', number: '1.1', title: 'Rule 1.1', content: '' })],
      gameData: [sopDatum, makeAmbushDatum()],
    })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId',
          name: 'system',
          component: SystemView,
          children: [
            {
              path: 'rule/:ruleId',
              name: 'system-rule',
              component: { template: '<div />' },
            },
          ],
        },
      ],
    })
    await router.push('/systems/sys1')
    await router.isReady()

    const wrapper = mount(
      defineComponent({
        template: '<router-view />',
      }),
      {
        global: {
          plugins: [pinia, router],
          stubs: {
            ...dialogStubs(),
            LeftPanelContent: true,
          },
        },
      },
    )
    await flushPromises()

    const sopButton = wrapper.find('[data-test="sop-toolbar-button"]')
    await sopButton.trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)

    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(true)
    expect(useGameDataPanelStore().sopOpen).toBe(false)
    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ambush')

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(useGameDataPanelStore().tableOpen).toBe(false)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ambush')
    expect(useGameDataPanelStore().sopOpen).toBe(true)

    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(true)
    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ambush')
    expect(useGameDataPanelStore().sopOpen).toBe(false)

    wrapper.unmount()
  })

  it('resets the selected table when switching Systems', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    const permissions = {
      'content.view_draft': true,
      'content.view_released': false,
    }
    const systems: Array<[string, GameDatum[]]> = [
      ['sys1', [makeAmbushDatum(), makeIftDatum()]],
      ['sys2', [makeAmbushDatum('table-sys2-ambush')]],
    ]
    for (const [id, tables] of systems) {
      useMembershipStore().setMembership(id, makeMembership(id, {}))
      contentSource.seedServerSystem({
        id,
        config: { global_rule_numbers: false },
        modules: [{ id: 'core', isCore: true, sortOrder: 0, permissions }],
      })
      contentSource.seedDraftContent({
        systemId: id,
        moduleId: 'core',
        rules: [
          makeRule(`${id}-1`, { module_id: 'core', number: '1.1', title: 'Rule 1.1', content: '' }),
        ],
        gameData: tables,
      })
    }

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId',
          name: 'system',
          component: SystemView,
          children: [
            {
              path: 'rule/:ruleId',
              name: 'system-rule',
              component: { template: '<div />' },
            },
          ],
        },
      ],
    })
    await router.push('/systems/sys1')
    await router.isReady()
    const wrapper = mount(
      defineComponent({ template: '<router-view />' }),
      {
        global: {
          plugins: [pinia, router],
          stubs: {
            ...dialogStubs(),
            LeftPanelContent: true,
          },
        },
      },
    )
    await flushPromises()
    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ambush')
    expect(useGameDataPanelStore().tableOpen).toBe(true)

    await router.push('/systems/sys2')
    await flushPromises()
    expect(useGameDataPanelStore().tableOpen).toBe(false)
    expect(useGameDataPanelStore().selectedTableId).toBeNull()

    wrapper.unmount()
  })
})

describe('TableSurface — proofreading', () => {
  beforeEach(() => {
    localStorage.clear()
    contentSource.reset()
    useOnline().online.value = true
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function seedReleasedTableReader(
    options: {
      tables?: GameDatum[]
      proofread?: boolean
      viewReleased?: boolean
      mode?: 'draft' | 'release'
    } = {},
  ): Promise<Pinia> {
    const pinia = createPinia()
    setActivePinia(pinia)
    const tables = options.tables ?? [makeAmbushDatum(), makeIftDatum()]
    await contentSource.seedSystem({
      id: 'sys1',
      modules: [
        {
          id: 'core',
          isCore: true,
          permissions: {
            'content.view_draft': true,
            'content.view_released': options.viewReleased ?? true,
            'content.proofread': options.proofread ?? true,
          },
        },
      ],
    })
    contentSource.seedReleasedContent({ moduleId: 'core', gameData: tables })
    contentSource.seedDraftContent({ moduleId: 'core', gameData: tables })
    const contentStore = useContentStore()
    await contentStore.fetchManifest('sys1')
    useReaderContextStore().setSourceMode('sys1', options.mode ?? 'release')
    contentStore.initializeSourceMode()
    await contentStore.fetchGameData('sys1', 'core')
    return pinia
  }

  async function seedProofreadStatus(
    threshold: number,
    proofreads: Record<string, { count: number; me: boolean }>,
  ): Promise<void> {
    contentSource.respondTo('get', '/systems/sys1/proofreads', {
      ok: true,
      data: { data: { threshold, proofreads } },
    })
    await useProofreadStore().fetchStatus('sys1')
  }

  it('shows the shared toggle in the Table header for the selected Released Table GameDatum', async () => {
    installViewportMatchMedia(1600)
    const pinia = await seedReleasedTableReader()
    await seedProofreadStatus(3, { 'game_datum:table-ambush': { count: 1, me: false } })
    const { wrapper } = mountSurface({ pinia, table: makeAmbushDatum() })

    const header = wrapper.find('[data-test="table-panel-header"]')
    const toggle = header.findComponent(ProofreadToggle)
    expect(toggle.exists()).toBe(true)
    expect(toggle.props('entityType')).toBe('game_datum')
    expect(toggle.props('entityId')).toBe('table-ambush')
    const button = header.find('button[aria-label="Add proofread mark"]')
    expect(button.exists()).toBe(true)
    expect(button.text()).toBe('1')
    expect(button.attributes('aria-pressed')).toBe('false')
    expect(button.attributes('data-proofread-band')).toBe('red')
  })

  it('updates the toggle when the selected Table changes', async () => {
    installViewportMatchMedia(1600)
    const pinia = await seedReleasedTableReader()
    await seedProofreadStatus(4, {
      'game_datum:table-ambush': { count: 1, me: false },
      'game_datum:table-ift': { count: 4, me: true },
    })
    const { wrapper, table } = mountSurface({ pinia, table: makeAmbushDatum() })

    let toggle = wrapper.findComponent(ProofreadToggle)
    expect(toggle.props('entityId')).toBe('table-ambush')
    expect(toggle.find('button').text()).toBe('1')
    expect(toggle.find('button').attributes('data-proofread-band')).toBe('red')

    table.value = makeIftDatum()
    await nextTick()

    toggle = wrapper.findComponent(ProofreadToggle)
    expect(toggle.props('entityType')).toBe('game_datum')
    expect(toggle.props('entityId')).toBe('table-ift')
    const button = toggle.find('button')
    expect(button.text()).toBe('4')
    expect(button.attributes('data-proofread-band')).toBe('green')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.attributes('aria-label')).toBe('Remove proofread mark')
  })

  it.each([
    [0, 'red', 'text-red-500'],
    [2, 'yellow', 'text-yellow-500'],
    [4, 'green', 'text-green-500'],
  ])(
    'colors the selected Table count %i against threshold 4 as %s',
    async (count, band, colorClass) => {
      installViewportMatchMedia(1600)
      const pinia = await seedReleasedTableReader()
      await seedProofreadStatus(4, { 'game_datum:table-ambush': { count, me: false } })
      const { wrapper } = mountSurface({ pinia, table: makeAmbushDatum() })

      const toggle = wrapper.findComponent(ProofreadToggle)
      const button = toggle.find('button')
      const countLabel = toggle.find('span')
      expect(button.text()).toBe(String(count))
      expect(button.attributes('data-proofread-band')).toBe(band)
      expect(countLabel.classes()).toContain(colorClass)
      expect(button.classes()).not.toContain(colorClass)
    },
  )

  it('adds and removes the caller mark for the selected Table via the shared toggle', async () => {
    installViewportMatchMedia(1600)
    const pinia = await seedReleasedTableReader()
    await seedProofreadStatus(3, {})
    contentSource.respondTo('post', '/systems/sys1/proofreads', {
      ok: true,
      data: {
        data: {
          threshold: 3,
          proofreads: { 'game_datum:table-ambush': { count: 1, me: true } },
        },
      },
    })
    const { wrapper } = mountSurface({ pinia, table: makeAmbushDatum() })

    let button = wrapper.findComponent(ProofreadToggle).find('button')
    expect(button.text()).toBe('0')
    expect(button.attributes('aria-label')).toBe('Add proofread mark')

    await button.trigger('click')
    await flushPromises()

    expect(contentSource.writes('post')[0]?.body).toEqual({
      entity_type: 'game_datum',
      entity_id: 'table-ambush',
    })
    button = wrapper.findComponent(ProofreadToggle).find('button')
    expect(button.text()).toBe('1')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.attributes('aria-label')).toBe('Remove proofread mark')

    contentSource.respondTo('del', '/systems/sys1/proofreads/game_datum/table-ambush', {
      ok: true,
      data: undefined,
    })
    contentSource.respondTo('get', '/systems/sys1/proofreads', {
      ok: true,
      data: { data: { threshold: 3, proofreads: {} } },
    })
    await button.trigger('click')
    await flushPromises()

    expect(contentSource.writes('del')[0]?.url).toBe(
      '/systems/sys1/proofreads/game_datum/table-ambush',
    )
    button = wrapper.findComponent(ProofreadToggle).find('button')
    expect(button.text()).toBe('0')
    expect(button.attributes('aria-pressed')).toBe('false')
    expect(button.attributes('aria-label')).toBe('Add proofread mark')
  })

  it('hides the toggle in Draft view even when the module grants proofreading', async () => {
    installViewportMatchMedia(1600)
    const pinia = await seedReleasedTableReader({ mode: 'draft' })
    const { wrapper } = mountSurface({ pinia, table: makeAmbushDatum() })

    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(true)
    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
    expect(wrapper.find('[data-proofread-band]').exists()).toBe(false)
  })

  it('hides the toggle when the caller lacks content.proofread', async () => {
    installViewportMatchMedia(1600)
    const pinia = await seedReleasedTableReader({ proofread: false })
    const { wrapper } = mountSurface({ pinia, table: makeAmbushDatum() })

    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(true)
    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
    expect(wrapper.find('[data-proofread-band]').exists()).toBe(false)
  })

  it('hides the toggle when the module lacks Released visibility', async () => {
    installViewportMatchMedia(1600)
    const pinia = await seedReleasedTableReader({ viewReleased: false })
    const { wrapper } = mountSurface({ pinia, table: makeAmbushDatum() })

    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(true)
    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
  })
})

describe('SystemView Released Table proofreading', () => {
  beforeEach(() => {
    localStorage.clear()
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the toggle for the open Released Table and follows the Table picker', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    useMembershipStore().setMembership('sys1', makeMembership('sys1', {}))
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [
        {
          id: 'core',
          isCore: true,
          sortOrder: 0,
          permissions: {
            'content.view_draft': false,
            'content.view_released': true,
            'content.proofread': true,
          },
        },
      ],
    })
    contentSource.seedReleasedContent({
      moduleId: 'core',
      rules: [
        makeRule('core-1', { module_id: 'core', number: '1.1', title: 'Rule 1.1', content: '' }),
      ],
      gameData: [makeAmbushDatum(), makeIftDatum()],
    })
    contentSource.respondTo('get', '/systems/sys1/proofreads', {
      ok: true,
      data: {
        data: {
          threshold: 3,
          proofreads: {
            'game_datum:table-ambush': { count: 1, me: false },
            'game_datum:table-ift': { count: 3, me: true },
          },
        },
      },
    })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId',
          name: 'system',
          component: SystemView,
          children: [
            {
              path: 'rule/:ruleId',
              name: 'system-rule',
              component: { template: '<div />' },
            },
          ],
        },
      ],
    })
    await router.push('/systems/sys1')
    await router.isReady()

    const wrapper = mount(
      defineComponent({ template: '<router-view />' }),
      {
        global: {
          plugins: [pinia, router],
          stubs: { ...dialogStubs(), LeftPanelContent: true },
        },
      },
    )
    await flushPromises()

    expect(useContentStore().effectiveViewMode).toBe('release')
    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()

    let toggle = wrapper.find('[data-test="table-panel-header"]').findComponent(ProofreadToggle)
    expect(toggle.exists()).toBe(true)
    expect(toggle.props('entityType')).toBe('game_datum')
    expect(toggle.props('entityId')).toBe('table-ambush')
    expect(toggle.find('button').text()).toBe('1')

    const pickerInput = wrapper.find('[data-test="table-picker-input"]')
    await pickerInput.trigger('focus')
    await pickerInput.setValue('inf')
    await nextTick()
    await wrapper.find('[data-test="table-picker-option"][data-table-slug="ift"]').trigger('click')
    await flushPromises()

    toggle = wrapper.find('[data-test="table-panel-header"]').findComponent(ProofreadToggle)
    expect(toggle.props('entityId')).toBe('table-ift')
    const button = toggle.find('button')
    expect(button.text()).toBe('3')
    expect(button.attributes('data-proofread-band')).toBe('green')
    expect(button.attributes('aria-pressed')).toBe('true')

    wrapper.unmount()
  })
})
