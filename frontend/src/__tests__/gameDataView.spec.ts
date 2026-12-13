import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

const featureState = vi.hoisted(() => ({ aslTables: true }))

vi.mock('@/lib/features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/features')>()
  return { ...actual, FEATURES: featureState }
})

import GameDataView from '@/views/GameDataView.vue'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import type { GameDatum, Module, System } from '@/types/domain'

function makeSystem(): System {
  return {
    id: 'sys1',
    slug: 'sys1',
    name: 'System',
    description: null,
    config: null,
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeModule(): Module {
  return {
    id: 'mod1',
    system_id: 'sys1',
    slug: 'mod1',
    name: 'Module mod1',
    description: null,
    config: null,
    is_core: true,
    sort_order: 0,
    draft_revision: 0,
    permissions: {
      'module.update': false,
      'module.delete': false,
      'content.view_live': true,
      'content.view_released': false,
      'content.edit': false,
      'content.proofread': true,
      'version.publish': false,
      'version.amend_latest': false,
      'subscription.manage': false,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeDatum(id: string, type: GameDatum['type'], content: Record<string, unknown> = {}): GameDatum {
  return {
    id,
    module_id: 'mod1',
    type,
    slug: id,
    name: `${type} ${id}`,
    content,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

async function mountView(gameDatumId: string, data: GameDatum[]) {
  const pinia = createPinia()
  setActivePinia(pinia)

  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem()
  systemStore.modulesBySystem['sys1'] = [makeModule()]

  const contentStore = useContentStore()
  contentStore.gameDataByModule['mod1'] = data

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/systems/:systemId/game-data/:gameDatumId',
        name: 'system-game-datum',
        component: GameDataView,
      },
    ],
  })
  await router.push(`/systems/sys1/game-data/${gameDatumId}`)
  await router.isReady()

  return mount(GameDataView, {
    global: {
      plugins: [pinia, router],
      stubs: {
        SopViewer: true,
        MatrixTable: true,
        AttributeTable: true,
        ModifierList: true,
      },
    },
  })
}

describe('GameDataView', () => {
  beforeEach(() => {
    featureState.aslTables = true
  })

  it.each(['vehicle', 'ordnance'] as const)(
    'treats a direct retired %s link as unavailable',
    async (type) => {
      const wrapper = await mountView('retired1', [makeDatum('retired1', type)])

      expect(wrapper.text()).toContain('Table not found.')
      expect(wrapper.text()).not.toContain(`${type} retired1`)
      expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
    },
  )

  it.each([
    ['sop', {}, 'sop1'],
    ['table', { kind: 'matrix', cells: {} }, 'table1'],
  ] as const)('keeps %s game data available and proofreadable', async (type, content, id) => {
    const wrapper = await mountView(id, [makeDatum(id, type, content)])

    expect(wrapper.text()).toContain(`${type} ${id}`)
    expect(wrapper.text()).not.toContain('Table not found.')
    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(true)
  })

  it('keeps ASL-kind tables unavailable while the table flag is off', async () => {
    featureState.aslTables = false
    const wrapper = await mountView('ift1', [makeDatum('ift1', 'table', { kind: 'ift' })])

    expect(wrapper.text()).toContain('Table not found.')
    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
  })
})
