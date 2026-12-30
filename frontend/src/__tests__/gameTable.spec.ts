import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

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

import GameTable from '@/tools/table/components/GameTable.vue'
import { useContentStore } from '@/stores/content'
import { useOnline } from '@/composables/useOnline'
import { contentSource, makeRule } from './helpers/fakeContentSource'
import type { TableDocument } from '@/tools/table/types'

const portableTable: TableDocument = {
  title: 'A11.4 Ambush {{L:A.11}}',
  notes: [
    { id: 'dagger', marker: '†', text: 'Night check {{L:A.11}}.', style: 'orange' },
    { id: 'plain', text: 'General note.' },
  ],
  blocks: [
    {
      id: 'drm',
      kind: 'modifier_list',
      title: '< enemy dr by at least 3 {{L:A.11}}',
      columns: [
        { field: 'value', label: 'drm' },
        { field: 'label', label: 'Cause' },
      ],
      entries: [
        {
          id: 'cavalry',
          label: 'Cavalry, vehicle, pillbox {{L:A.11}}',
          value: '+2',
          refs: ['dagger'],
          style: 'orange',
        },
        { id: 'concealed', label: 'Concealed', value: '-2' },
      ],
    },
  ],
}

describe('GameTable', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(async () => {
    pinia = createPinia()
    setActivePinia(pinia)
    contentSource.reset()
    useOnline().online.value = true
    await contentSource.seedSystem({
      modules: [{ id: 'mod1', permissions: { 'content.view_draft': true } }],
    })
    contentSource.seedDraftContent({
      moduleId: 'mod1',
      rules: [makeRule('rule-a11', { module_id: 'mod1', number: 'A.11', title: 'Ambush', content: '' })],
    })
    await useContentStore().fetchRules('sys1', 'mod1')
  })

  it('renders modifier lists generically with title, columns, entries, notes, styles, and rule links', () => {
    const wrapper = mount(GameTable, {
      props: { content: portableTable, moduleId: 'mod1' },
      global: { plugins: [pinia] },
    })

    expect(wrapper.find('[data-table-title]').text()).toContain('A11.4 Ambush')
    expect(wrapper.find('[data-table-block][data-block-id="drm"]').exists()).toBe(true)
    expect(wrapper.find('[data-table-block-title]').text()).toContain('< enemy dr by at least 3')

    const headers = wrapper.findAll('th[data-column-field]')
    expect(headers.map((header) => header.attributes('data-column-field'))).toEqual([
      'value',
      'label',
    ])
    expect(headers[0]!.text()).toBe('drm')
    expect(headers[1]!.text()).toBe('Cause')

    const row = wrapper.find('[data-entry-id="cavalry"]')
    expect(row.find('[data-entry-value]').text()).toBe('+2')
    expect(row.find('[data-entry-value]').classes()).toContain('text-orange-400')
    expect(row.find('[data-entry-label]').text()).toContain('Cavalry, vehicle, pillbox')

    const marker = row.find('[data-table-note-ref="dagger"]')
    expect(marker.exists()).toBe(true)
    expect(marker.text()).toBe('†')
    expect(marker.classes()).toContain('text-orange-400')

    const notes = wrapper.find('[data-table-notes]')
    expect(notes.find('[data-note-id="dagger"]').text()).toContain('†')
    expect(notes.find('[data-note-id="dagger"] [data-table-note-text]').text()).toContain(
      'Night check',
    )
    expect(notes.find('[data-note-id="plain"]').text()).toContain('General note.')
    expect(notes.find('[data-note-id="plain"] [data-table-note-marker]').exists()).toBe(false)

    const links = wrapper.findAll('[data-table-document] a[data-rule-number="A.11"]')
    expect(links.length).toBeGreaterThanOrEqual(4)
    for (const link of links) {
      expect(link.attributes('data-rule-state')).toBe('active')
      expect(link.element.closest('[data-rule-context="mod1"]')).not.toBeNull()
    }

    expect(wrapper.find('[data-table-document]').text()).not.toContain('{{L:')
  })

  it('ignores an unknown note reference at render time', () => {
    const content: TableDocument = {
      ...portableTable,
      blocks: [
        {
          ...portableTable.blocks[0]!,
          kind: 'modifier_list',
          entries: [{ id: 'one', label: 'One', value: 1, refs: ['missing'], style: 'unknown' }],
        } as TableDocument['blocks'][number],
      ],
    }

    const wrapper = mount(GameTable, {
      props: { content, moduleId: 'mod1' },
      global: { plugins: [pinia] },
    })

    const row = wrapper.find('[data-entry-id="one"]')
    expect(row.find('[data-table-note-ref]').exists()).toBe(false)
    expect(row.find('[data-entry-value]').classes()).not.toContain('unknown')
  })
})
