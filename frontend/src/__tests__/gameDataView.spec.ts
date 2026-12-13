import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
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

import GameDataView from '@/views/GameDataView.vue'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import { useContentStore } from '@/stores/content'
import { contentSource, makeGameDatum } from './helpers/fakeContentSource'
import type { GameDatum, ModulePermissions } from '@/types/domain'

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.proofread': true,
}

async function mountView(
  gameDatumId: string,
  data: GameDatum[],
  permissions: Partial<ModulePermissions> = draftReader,
) {
  const pinia = createPinia()
  setActivePinia(pinia)

  await contentSource.seedSystem({ modules: [{ id: 'mod1', permissions }] })
  contentSource.seedDraftContent({ moduleId: 'mod1', gameData: data })
  await useContentStore().fetchGameData('sys1', 'mod1')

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
    contentSource.reset()
  })

  it.each(['table', 'vehicle', 'ordnance'] as const)(
    'treats a direct %s link as unavailable',
    async (type) => {
      const wrapper = await mountView('retired1', [
        makeGameDatum('retired1', { type, name: `${type} retired1` }),
      ])

      expect(wrapper.text()).toContain('Game data not found.')
      expect(wrapper.text()).not.toContain(`${type} retired1`)
      expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
    },
  )

  it('keeps SOP game data available and shows the toggle when the store grants proofreading', async () => {
    const wrapper = await mountView('sop1', [
      makeGameDatum('sop1', { type: 'sop', name: 'sop sop1' }),
    ])

    expect(wrapper.text()).toContain('sop sop1')
    expect(wrapper.text()).not.toContain('Game data not found.')
    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(true)
  })

  it('hides the proofread toggle when the store denies proofreading', async () => {
    const wrapper = await mountView(
      'sop1',
      [makeGameDatum('sop1', { type: 'sop' })],
      { 'content.view_draft': true, 'content.proofread': false },
    )

    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
  })
})
