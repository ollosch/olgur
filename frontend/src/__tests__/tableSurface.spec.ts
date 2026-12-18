import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.mock('vue-sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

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

import TableSurface from '@/components/game-data/TableSurface.vue'
import SystemView from '@/views/SystemView.vue'
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useMembershipStore } from '@/stores/membership'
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
import type { TableDocument } from '@/types/table'
import toHitFixture from './fixtures/to-hit-table.json'

const toHitContent: TableDocument = (
  toHitFixture as unknown as { content: TableDocument }
).content

const ambushContent: TableDocument = {
  title: 'A11.4 Ambush',
  notes: [],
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
        { id: 'cavalry', label: 'Cavalry, vehicle, pillbox', value: '+2' },
        { id: 'leadership', label: 'Leadership if not alone', value: '+x' },
        { id: 'concealed', label: 'Concealed', value: '-2' },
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
        },
        {
          id: 'area-fire-pinned',
          label: '• By Pinned firer',
          value: '×1/2',
          refs: ['fn-f'],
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

function makeToHitDatum(id = 'table-to-hit'): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'table',
    slug: 'to-hit',
    name: 'C3–C6 To Hit Table',
    content: toHitContent as unknown as Record<string, unknown>,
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

  it('docks as a right panel above 1500px and closes from its control', async () => {
    installViewportMatchMedia(1600)
    const { wrapper, open } = mountSurface()

    const panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.exists()).toBe(true)
    expect(wrapper.find('[data-test="table-modal"]').exists()).toBe(false)
    expect(panel.find('[data-test="table-panel-title"]').text()).toBe('A11.4 Ambush')
    expect(panel.text()).toContain('Cavalry, vehicle, pillbox')
    expect(panel.text()).toContain('+2')
    expect(panel.find('[data-table-contexts]').exists()).toBe(false)
    expect(panel.find('[data-table-helper-summary]').exists()).toBe(false)
    expect(panel.findAll('input, select, textarea, [role="checkbox"]')).toHaveLength(0)

    await panel.find('[data-test="table-panel-close"]').trigger('click')
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)
  })

  it('opens as a full-screen modal at 1500px or narrower and reports dialog close', async () => {
    installViewportMatchMedia(1200)
    const { wrapper, open } = mountSurface()

    const modal = wrapper.find('[data-test="table-modal"]')
    expect(modal.exists()).toBe(true)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)
    expect(modal.text()).toContain('A11.4 Ambush')

    wrapper.findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)
    await nextTick()
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="table-modal"]').exists()).toBe(false)
  })

  it('resets picker selections and contexts when the table closes, reopens, or switches', async () => {
    installViewportMatchMedia(1600)
    const { wrapper, open, table } = mountSurface({ table: makeToHitDatum() })

    let panel = wrapper.find('[data-test="table-panel"]')
    await panel.find('[data-table-contexts] [data-context-id="range-band"]').setValue('13')
    expect(panel.find('[data-context-resolved]').text()).toBe('13-18')

    const barrelShort = panel.find(
      '[data-block-id="c4-gun-ammo"] tr[data-grid-row-id="barrel-short"]',
    )
    await barrelShort.find('[data-picker-toggle]').setValue(true)
    expect(barrelShort.find('[data-picker-contribution]').text()).toBe('-1')
    expect(
      panel.find('[data-block-id="c4-gun-ammo"] [data-picker-total-value]').text(),
    ).toBe('-1')

    const pinned = panel.find(
      '[data-block-id="c5-firer-drm"] [data-entry-id="case-d-pinned"]',
    )
    await pinned.find('[data-picker-toggle]').setValue(true)
    expect(
      panel.find('[data-block-id="c5-firer-drm"] [data-picker-total-value]').text(),
    ).toBe('+2')

    await panel.find('[data-test="table-panel-close"]').trigger('click')
    expect(open.value).toBe(false)
    open.value = true
    await nextTick()

    panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.exists()).toBe(true)
    expect(
      (panel.find('[data-table-contexts] [data-context-id="range-band"]').element as HTMLInputElement)
        .value,
    ).toBe('0')
    expect(panel.find('[data-context-resolved]').text()).toBe('0-6')
    expect(
      (
        panel.find(
          '[data-block-id="c4-gun-ammo"] tr[data-grid-row-id="barrel-short"] [data-picker-toggle]',
        ).element as HTMLInputElement
      ).checked,
    ).toBe(false)
    expect(
      panel.find('[data-block-id="c4-gun-ammo"] [data-picker-total-value]').text(),
    ).toBe('0')
    expect(
      panel.find('[data-block-id="c5-firer-drm"] [data-picker-total-value]').text(),
    ).toBe('0')
    expect(panel.find('[data-helper-metric="basic-th"] [data-helper-value]').text()).toBe('10')
    expect(
      panel.find('[data-helper-metric="hit-probability"] [data-helper-value]').text(),
    ).toBe('91.7%')

    // Interact again, then switch to another table record while open.
    await panel.find('[data-table-contexts] [data-context-id="range-band"]').setValue('13')
    await panel
      .find('[data-block-id="c4-gun-ammo"] tr[data-grid-row-id="barrel-short"] [data-picker-toggle]')
      .setValue(true)
    expect(panel.find('[data-helper-metric="c4-total"] [data-helper-value]').text()).toBe('-1')

    table.value = makeToHitDatum('table-to-hit-2')
    await nextTick()
    panel = wrapper.find('[data-test="table-panel"]')
    expect(
      (panel.find('[data-table-contexts] [data-context-id="range-band"]').element as HTMLInputElement)
        .value,
    ).toBe('0')
    expect(
      (
        panel.find(
          '[data-block-id="c4-gun-ammo"] tr[data-grid-row-id="barrel-short"] [data-picker-toggle]',
        ).element as HTMLInputElement
      ).checked,
    ).toBe(false)
    expect(panel.find('[data-helper-metric="c4-total"] [data-helper-value]').text()).toBe('0')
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

  it('opens the imported Ambush table from the Tables toolbar picker and closes it', async () => {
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
            VersionStatusBadge: true,
          },
        },
      },
    )
    await flushPromises()

    expect(useContentStore().activeTables.map((table) => table.slug)).toEqual(['ambush'])
    expect(wrapper.find('[data-test="tables-toc"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="table-open"]').exists()).toBe(false)

    const button = wrapper.find('[data-test="tables-toolbar-button"]')
    expect(button.exists()).toBe(true)
    expect(button.attributes('title')).toBe('Tables')

    await button.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="table-picker-dialog"]').exists()).toBe(true)
    await wrapper.find('[data-test="table-picker-search"]').setValue('amb')
    await wrapper.find('[data-test="table-picker-item"][data-table-slug="ambush"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="table-picker-dialog"]').exists()).toBe(false)
    expect(useGameDataPanelStore().openTableId).toBe('table-ambush')
    const panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.find('[data-table-title]').text()).toBe('A11.4 Ambush')
    expect(panel.text()).toContain('Cavalry, vehicle, pillbox')
    expect(panel.text()).toContain('+x')

    await panel.find('[data-test="table-panel-close"]').trigger('click')
    await flushPromises()
    expect(useGameDataPanelStore().openTableId).toBeNull()
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('opens the imported IFT from the Tables picker with its matrix, notes, and separate modifier groups', async () => {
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
            VersionStatusBadge: true,
          },
        },
      },
    )
    await flushPromises()

    expect(useContentStore().activeTables.map((table) => table.slug)).toEqual(['ambush', 'ift'])

    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-test="table-picker-search"]').setValue('inf')
    const items = wrapper.findAll('[data-test="table-picker-item"]')
    expect(items).toHaveLength(1)
    expect(items[0]!.attributes('data-table-slug')).toBe('ift')
    await items[0]!.trigger('click')
    await flushPromises()

    const panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.find('[data-test="table-panel-title"]').text()).toBe(
      'A7 Infantry Fire Table (IFT)',
    )
    expect(panel.find('[data-table-title]').text()).toBe('A7 INFANTRY FIRE TABLE (IFT)')

    const matrix = panel.find('[data-table-block][data-block-id="matrix"]')
    expect(matrix.exists()).toBe(true)
    expect(matrix.attributes('data-block-kind')).toBe('grid')
    expect(matrix.find('[data-grid-scroll]').classes()).toContain('overflow-x-auto')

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
    expect(
      headerRows[1]!
        .find('[data-grid-header-col][data-grid-col="fp36"] [data-grid-header-value]')
        .classes(),
    ).toContain('text-orange-400')

    const row2 = matrix.find('tr[data-grid-row][data-grid-row-id="dr-2"]')
    expect(row2.find('[data-grid-row-label]').text()).toBe('2')
    const row2Fp6 = row2.find('td[data-grid-col="fp6"]')
    expect(row2Fp6.text()).toContain('1KIA')
    expect(row2Fp6.find('[data-table-note-ref="flame-ft"]').text()).toBe('•')
    expect(row2Fp6.find('[data-table-note-ref="flame-ft"]').classes()).toContain('text-red-400')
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

    const links = panel.findAll('a[data-rule-number="A.7.2.3"]')
    expect(links.length).toBeGreaterThanOrEqual(3)
    for (const link of links) {
      expect(link.attributes('data-rule-state')).toBe('active')
      expect(link.element.closest('[data-rule-context="core"]')).not.toBeNull()
    }

    await row2.find('[data-grid-row-label]').trigger('click')
    expect(row2.attributes('data-grid-row-selected')).toBe('true')
    expect(row2.find('td[data-grid-col="fp6"]').classes()).toContain('bg-primary/10')

    expect(panel.findAll('input, select, textarea, [role="checkbox"]')).toHaveLength(0)

    wrapper.unmount()
  })

  it('opens the imported To Hit table from the Tables picker and drives the interactive helper', async () => {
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
        makeRule('core-c5', { module_id: 'core', number: 'C.5.1', title: 'Case A', content: '' }),
        makeRule('core-c517', { module_id: 'core', number: 'C.5.7', title: 'Case G', content: '' }),
      ],
      gameData: [makeAmbushDatum(), makeIftDatum(), makeToHitDatum()],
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
            VersionStatusBadge: true,
          },
        },
      },
    )
    await flushPromises()

    expect(useContentStore().activeTables.map((table) => table.slug)).toEqual([
      'ambush',
      'ift',
      'to-hit',
    ])

    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-test="table-picker-search"]').setValue('to hit')
    const items = wrapper.findAll('[data-test="table-picker-item"]')
    expect(items).toHaveLength(1)
    expect(items[0]!.attributes('data-table-slug')).toBe('to-hit')
    await items[0]!.trigger('click')
    await flushPromises()

    const panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.find('[data-test="table-panel-title"]').text()).toBe('C3–C6 To Hit Table')
    expect(panel.find('[data-table-title]').text()).toBe('C3–C6 To Hit Table')

    const blocks = panel.findAll('[data-table-block]')
    expect(blocks.map((block) => block.attributes('data-block-id'))).toEqual([
      'c3-to-hit',
      'c4-gun-ammo',
      'c5-firer-drm',
      'c6-target-drm',
    ])
    expect(blocks.map((block) => block.find('[data-table-block-title]').text())).toEqual([
      'C3 TO HIT TABLE',
      'C4 GUN & AMMO BASIC TO HIT NUMBER MODIFICATIONS',
      'C5 FIRER-BASED HIT DETERMINATION DRM',
      'C6 TARGET-BASED HIT DETERMINATION DRM',
    ])

    const c3 = panel.find('[data-table-block][data-block-id="c3-to-hit"]')
    const vehicle = c3.find('tr[data-grid-row-id="vehicle"]')
    expect(vehicle.find('[data-grid-row-label]').text()).toContain('Vehicle')
    expect(vehicle.find('[data-grid-row-label] [data-table-note-ref="atr-mg-black"]').text()).toBe(
      '•',
    )
    const vehicleFirst = vehicle.find('td[data-grid-col="range-0-6"]')
    expect(
      vehicleFirst
        .findAll('[data-grid-cell-part]')
        .map((part) => part.attributes('data-grid-cell-part-key')),
    ).toEqual(['black', 'red'])
    expect(vehicleFirst.find('[data-grid-cell-part-key="black"]').text()).toBe('10')
    expect(vehicleFirst.find('[data-grid-cell-part-key="red"]').text()).toBe('10')
    expect(
      vehicleFirst.find('[data-grid-cell-part-key="red"] [data-grid-cell-value]').classes(),
    ).toContain('text-red-400')
    const vehicleLast = vehicle.find('td[data-grid-col="range-over-54"]')
    expect(vehicleLast.find('[data-grid-cell-part-key="black"]').text()).toBe('2')
    expect(vehicleLast.find('[data-grid-cell-part-key="red"]').text()).toBe('0')

    const area = c3.find('tr[data-grid-row-id="area"]')
    const areaCell = area.find('td[data-grid-col="range-13-18"]')
    expect(areaCell.findAll('[data-grid-cell-part]').map((part) => part.attributes('data-grid-cell-part-key'))).toEqual(['red'])
    expect(areaCell.find('[data-grid-cell-value]').text()).toBe('8')
    expect(areaCell.find('[data-grid-cell-value]').classes()).toContain('text-red-400')

    const c4 = panel.find('[data-table-block][data-block-id="c4-gun-ammo"]')
    const shortBarrel = c4.find('tr[data-grid-row-id="barrel-short"]')
    expect(shortBarrel.find('[data-grid-row-label]').text()).toBe('* Weapon')
    expect(shortBarrel.find('td[data-grid-col="range-13-18"]').text()).toBe('-1')
    expect(shortBarrel.find('td[data-grid-col="range-0-6"]').text()).toBe('0')

    const c5 = panel.find('[data-table-block][data-block-id="c5-firer-drm"]')
    const caseA = c5.find('[data-entry-id="case-a-first-hexspine"]')
    expect(caseA.find('[data-entry-label]').text()).toContain('Firer outside CA')
    expect(caseA.find('[data-entry-value]').text()).toBe('T +1 / ST +2 / NT +3')
    expect(caseA.find('[data-table-note-ref="na-sw"]').text()).toBe('s')
    expect(caseA.find('[data-table-note-ref="na-sw"]').classes()).toContain('text-fuchsia-400')
    expect(caseA.find('a[data-rule-number="C.5.1"]').attributes('data-rule-state')).toBe('active')
    expect(c5.find('[data-entry-id="case-g-deliberate-immobilization"] [data-table-note-ref="hull-hit"]').text()).toBe('HH')

    const c6 = panel.find('[data-table-block][data-block-id="c6-target-drm"]')
    const caseJ = c6.find('[data-entry-id="case-j-moving"]')
    expect(caseJ.find('[data-entry-label]').text()).toContain('Moving/Motion Vehicle')
    expect(caseJ.find('[data-entry-value]').text()).toBe('+2')
    expect(caseJ.find('[data-table-note-ref="aerial"]').text()).toBe('@')
    expect(caseJ.find('[data-table-note-ref="aerial"]').classes()).toContain('text-indigo-400')
    expect(caseJ.find('[data-table-note-ref="latw"]').text()).toBe('l')

    const notes = panel.find('[data-table-notes]')
    expect(notes.find('[data-note-id="na-area"] [data-table-note-marker]').text()).toBe('†')
    expect(notes.find('[data-note-id="na-area"] [data-table-note-text]').text()).toContain(
      'NA when using Area Target Type.',
    )

    expect(panel.find('[data-table-contexts]').exists()).toBe(true)
    expect(panel.find('[data-table-helper-summary]').exists()).toBe(true)
    expect(panel.find('[data-block-id="c3-to-hit"] [data-picker-control]').exists()).toBe(false)
    expect(panel.find('[data-block-id="c4-gun-ammo"] [data-picker-control]').exists()).toBe(true)
    expect(
      panel.find('[data-block-id="c5-firer-drm"] [data-entry-id="case-c4-motion-firer"] [data-picker-control]').exists(),
    ).toBe(false)

    const helperValue = (metricId: string): string =>
      panel.find(`[data-helper-metric="${metricId}"] [data-helper-value]`).text()
    const blockTotal = (blockId: string): string =>
      panel.find(`[data-block-id="${blockId}"] [data-picker-total-value]`).text()
    const rangeInput = () => panel.find('[data-table-contexts] [data-context-id="range-band"]')

    expect(helperValue('basic-th')).toBe('10')
    expect(helperValue('c4-total')).toBe('0')
    expect(helperValue('modified-th')).toBe('10')
    expect(helperValue('drm-total')).toBe('0')
    expect(helperValue('hit-probability')).toBe('91.7%')

    // Entering 13 hexes maps to range-13-18: Vehicle black Basic TH# becomes 8.
    await rangeInput().setValue('13')
    expect(panel.find('[data-context-resolved]').text()).toBe('13-18')
    expect(helperValue('basic-th')).toBe('8')
    expect(helperValue('modified-th')).toBe('8')
    expect(helperValue('hit-probability')).toBe('72.2%')

    // C4 row picks that row's cell for the active range band (-1 at 13-18, -2 at 25-30).
    const caliber57 = panel.find(
      '[data-block-id="c4-gun-ammo"] tr[data-grid-row-id="caliber-57mm"]',
    )
    await caliber57.find('[data-picker-toggle]').setValue(true)
    expect(caliber57.find('[data-picker-contribution]').text()).toBe('-1')
    expect(blockTotal('c4-gun-ammo')).toBe('-1')
    expect(helperValue('c4-total')).toBe('-1')
    expect(helperValue('modified-th')).toBe('7')
    expect(helperValue('hit-probability')).toBe('58.3%')

    await rangeInput().setValue('25')
    expect(panel.find('[data-context-resolved]').text()).toBe('25-30')
    expect(helperValue('basic-th')).toBe('6')
    expect(caliber57.find('[data-picker-contribution]').text()).toBe('-2')
    expect(blockTotal('c4-gun-ammo')).toBe('-2')
    expect(helperValue('c4-total')).toBe('-2')
    expect(helperValue('modified-th')).toBe('4')
    expect(helperValue('hit-probability')).toBe('16.7%')

    // Switching to red Basic TH# at 25-30 gives Vehicle 5, modified 3.
    await panel
      .find('[data-table-contexts] [data-context-id="th-color"]')
      .setValue('red')
    expect(helperValue('basic-th')).toBe('5')
    expect(helperValue('modified-th')).toBe('3')
    expect(helperValue('hit-probability')).toBe('8.3%')

    // C5 fixed entry adds +2 DRM: target becomes 3 - 2 = 1 -> 0%.
    const pinned = panel.find(
      '[data-block-id="c5-firer-drm"] [data-entry-id="case-d-pinned"]',
    )
    await pinned.find('[data-picker-toggle]').setValue(true)
    expect(pinned.find('[data-picker-contribution]').text()).toBe('+2')
    expect(blockTotal('c5-firer-drm')).toBe('+2')
    expect(helperValue('drm-total')).toBe('+2')
    expect(helperValue('hit-probability')).toBe('0%')

    // C5 context lookup follows the turret-type context.
    const caseAEntry = panel.find(
      '[data-block-id="c5-firer-drm"] [data-entry-id="case-a-first-hexspine"]',
    )
    await caseAEntry.find('[data-picker-toggle]').setValue(true)
    expect(caseAEntry.find('[data-picker-contribution]').text()).toBe('+1')
    expect(helperValue('drm-total')).toBe('+3')
    await panel
      .find('[data-table-contexts] [data-context-id="turret-type"]')
      .setValue('st')
    expect(caseAEntry.find('[data-picker-contribution]').text()).toBe('+2')
    expect(helperValue('drm-total')).toBe('+4')

    // C5 quantity entry: default 1 then quantity 2.
    const additionalHexspine = panel.find(
      '[data-block-id="c5-firer-drm"] [data-entry-id="case-a-additional-hexspine"]',
    )
    await additionalHexspine.find('[data-picker-toggle]').setValue(true)
    expect(additionalHexspine.find('[data-picker-contribution]').text()).toBe('+1')
    expect(helperValue('drm-total')).toBe('+5')
    const quantityInput = additionalHexspine.find('input[data-picker-quantity]')
    const quantityElement = quantityInput.element as HTMLInputElement
    quantityElement.value = '2'
    await quantityInput.trigger('input')
    expect(additionalHexspine.find('[data-picker-contribution]').text()).toBe('+2')
    expect(blockTotal('c5-firer-drm')).toBe('+6')
    expect(helperValue('drm-total')).toBe('+6')

    // C6 choice entry: default first option -2, then change to +2.
    const targetSize = panel.find(
      '[data-block-id="c6-target-drm"] [data-entry-id="case-p-target-size"]',
    )
    await targetSize.find('[data-picker-toggle]').setValue(true)
    expect(targetSize.find('[data-picker-contribution]').text()).toBe('-2')
    expect(blockTotal('c6-target-drm')).toBe('-2')
    expect(helperValue('drm-total')).toBe('+4')
    await targetSize.find('select[data-picker-choice]').setValue('size-plus-2')
    expect(targetSize.find('[data-picker-contribution]').text()).toBe('+2')
    expect(blockTotal('c6-target-drm')).toBe('+2')
    expect(helperValue('drm-total')).toBe('+8')

    // Area target type has only a red Basic TH#; black leaves the Basic/Modified TH#
    // and probability unavailable without enforcing rules.
    await panel
      .find('[data-table-contexts] [data-context-id="target-type"]')
      .setValue('area')
    await panel
      .find('[data-table-contexts] [data-context-id="th-color"]')
      .setValue('black')
    expect(helperValue('basic-th')).toBe('—')
    expect(helperValue('modified-th')).toBe('—')
    expect(helperValue('hit-probability')).toBe('—')
    expect(panel.find('[data-table-helper-summary]').attributes('data-helper-available')).toBe(
      'false',
    )
    expect(helperValue('c4-total')).toBe('-2')
    expect(helperValue('drm-total')).toBe('+8')

    await panel
      .find('[data-table-contexts] [data-context-id="th-color"]')
      .setValue('red')
    expect(helperValue('basic-th')).toBe('7')
    expect(helperValue('modified-th')).toBe('5')
    expect(panel.find('[data-table-helper-summary]').attributes('data-helper-available')).toBe(
      'true',
    )

    // Closing and reopening the shared table surface resets ephemeral picker state.
    await panel.find('[data-test="table-panel-close"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)

    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-test="table-picker-search"]').setValue('to hit')
    await wrapper
      .find('[data-test="table-picker-item"][data-table-slug="to-hit"]')
      .trigger('click')
    await flushPromises()
    const reopened = wrapper.find('[data-test="table-panel"]')
    expect(reopened.find('[data-helper-metric="basic-th"] [data-helper-value]').text()).toBe('10')
    expect(reopened.find('[data-helper-metric="c4-total"] [data-helper-value]').text()).toBe('0')
    expect(
      reopened.find('[data-helper-metric="hit-probability"] [data-helper-value]').text(),
    ).toBe('91.7%')
    expect(
      (reopened.find('[data-table-contexts] [data-context-id="range-band"]').element as HTMLInputElement)
        .value,
    ).toBe('0')
    expect(
      (
        reopened.find(
          '[data-block-id="c4-gun-ammo"] tr[data-grid-row-id="caliber-57mm"] [data-picker-toggle]',
        ).element as HTMLInputElement
      ).checked,
    ).toBe(false)
    expect(
      reopened.find('[data-block-id="c5-firer-drm"] [data-picker-total-value]').text(),
    ).toBe('0')
    expect(
      reopened.find('[data-block-id="c6-target-drm"] [data-picker-total-value]').text(),
    ).toBe('0')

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
            VersionStatusBadge: true,
          },
        },
      },
    )
    await flushPromises()

    const sopButton = wrapper.find('[data-test="sop-toolbar-button"]')
    expect(sopButton.exists()).toBe(true)
    await sopButton.trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)

    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-test="table-picker-item"][data-table-slug="ambush"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(true)
    expect(useGameDataPanelStore().sopOpen).toBe(false)
    expect(useGameDataPanelStore().openTableId).toBe('table-ambush')

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(useGameDataPanelStore().openTableId).toBeNull()
    expect(useGameDataPanelStore().sopOpen).toBe(true)

    wrapper.unmount()
  })
})
