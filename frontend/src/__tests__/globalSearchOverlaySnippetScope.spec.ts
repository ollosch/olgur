import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { dialogStubs } from './helpers/dialogStubs'

vi.mock('@/lib/search', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/search')>()
  return {
    ...actual,
    search: vi.fn(() => [
      {
        kind: 'table',
        key: 'table',
        label: 'Tables',
        results: [
          {
            kind: 'table',
            id: 'table-1',
            label: 'Fire Table',
            snippet: 'built-in snippet must stay hidden',
            target: { kind: 'table', tableId: 'table-1', moduleId: 'mod1' },
          },
        ],
        total: 1,
        hiddenCount: 0,
      },
      {
        kind: 'tool-entry',
        key: 'published:terrain',
        label: 'Terrain',
        results: [
          {
            kind: 'tool-entry',
            id: 'b-woods',
            label: 'Woods',
            snippet: 'B · 13. · Woods',
            target: {
              kind: 'tool-entry',
              toolId: 'terrain-chart',
              entryId: 'b-woods',
            },
          },
        ],
        total: 1,
        hiddenCount: 0,
      },
    ]),
  }
})

import GlobalSearchOverlay from '@/components/GlobalSearchOverlay.vue'

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/systems/:systemId', name: 'system', component: { template: '<div />' } },
    ],
  })
}

describe('GlobalSearchOverlay — snippet scope', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('renders snippets only on tool-entry results', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [createTestRouter(), pinia],
        stubs: { ...dialogStubs(), IndexEntryResult: true },
      },
    })

    await wrapper.find('input').setValue('fire')

    const tableResult = wrapper.find('[data-test="search-table-result"]')
    expect(tableResult.exists()).toBe(true)
    expect(
      tableResult.find('[data-test="search-result-snippet"]').exists(),
    ).toBe(false)

    const toolEntryResult = wrapper.find(
      '[data-test="search-tool-entry-result"]',
    )
    expect(toolEntryResult.exists()).toBe(true)
    expect(
      toolEntryResult.find('[data-test="search-result-snippet"]').text(),
    ).toBe('B · 13. · Woods')
  })
})
