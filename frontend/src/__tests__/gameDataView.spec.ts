import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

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
      'content.view_draft': true,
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

function makeDatum(
  id: string,
  type: GameDatum['type'],
  content: Record<string, unknown> = {},
): GameDatum {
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

async function mountView(
  gameDatumId: string,
  data: GameDatum[],
  module: Module = makeModule(),
  canProofread?: boolean,
) {
  const pinia = createPinia()
  setActivePinia(pinia)

  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem()
  systemStore.modulesBySystem['sys1'] = [module]

  const contentStore = useContentStore()
  contentStore.gameDataByModule['mod1'] = data
  if (canProofread !== undefined) {
    vi.spyOn(contentStore, 'canProofread').mockReturnValue(canProofread)
  }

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
      },
    },
  })
}

describe('GameDataView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it.each(['table', 'vehicle', 'ordnance'] as const)(
    'treats a direct %s link as unavailable',
    async (type) => {
      const wrapper = await mountView('retired1', [makeDatum('retired1', type)])

      expect(wrapper.text()).toContain('Game data not found.')
      expect(wrapper.text()).not.toContain(`${type} retired1`)
      expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
    },
  )

  it('keeps SOP game data available and shows the toggle when the store grants proofreading', async () => {
    const wrapper = await mountView('sop1', [makeDatum('sop1', 'sop')], makeModule(), true)

    expect(wrapper.text()).toContain('sop sop1')
    expect(wrapper.text()).not.toContain('Game data not found.')
    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(true)
  })

  it('hides the proofread toggle when the store denies proofreading', async () => {
    const wrapper = await mountView('sop1', [makeDatum('sop1', 'sop')], makeModule(), false)

    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
  })
})
