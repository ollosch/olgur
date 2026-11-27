import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'

const mockGet = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    patch: vi.fn(),
    loading: mockLoading,
  })),
}))

vi.mock('@/components/ui/button', () => ({
  Button: defineComponent({
    name: 'ButtonStub',
    template: '<button v-bind="$attrs"><slot /></button>',
  }),
}))

import SystemPresentationView from '@/views/SystemPresentationView.vue'
import type { PresentationSystem } from '@/types/domain'

const passthrough = defineComponent({ template: '<div><slot /></div>' })

function makePresentation(overrides: Partial<PresentationSystem> = {}): PresentationSystem {
  return {
    id: 'sys1',
    slug: 'public-game',
    name: 'Public Game',
    description: 'A game anyone can discover.',
    cover_image: 'https://example.com/cover.png',
    modules: [
      {
        id: 'mod1',
        slug: 'core',
        name: 'Core',
        description: 'The core module.',
        cover_image: 'https://example.com/core.png',
        is_core: true,
        sort_order: 0,
        released: true,
        latest_released_version: '1.2.0',
        released_at: '2024-01-01T00:00:00+00:00',
      },
      {
        id: 'mod2',
        slug: 'expansion',
        name: 'Expansion',
        description: null,
        cover_image: null,
        is_core: false,
        sort_order: 1,
        released: false,
        latest_released_version: null,
        released_at: null,
      },
    ],
    ...overrides,
  }
}

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: passthrough },
      {
        path: '/systems/:systemId/presentation',
        name: 'system-presentation',
        component: passthrough,
      },
    ],
  })
}

async function mountView() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = makeRouter()
  await router.push('/systems/sys1/presentation')
  await router.isReady()

  const wrapper = mount(SystemPresentationView, {
    global: {
      plugins: [pinia, router],
    },
  })

  await flushPromises()

  return { wrapper, router }
}

describe('SystemPresentationView', () => {
  beforeEach(() => {
    mockGet.mockReset()
  })

  it('renders system metadata, cover image, and modules with release status', async () => {
    mockGet.mockResolvedValue({ ok: true, data: { data: makePresentation() } })

    const { wrapper } = await mountView()

    expect(mockGet).toHaveBeenCalledWith('/systems/sys1/presentation')

    const text = wrapper.text()
    expect(text).toContain('Public Game')
    expect(text).toContain('A game anyone can discover.')
    expect(text).toContain('Core')
    expect(text).toContain('Expansion')
    expect(text).toContain('1.2.0')
    expect(text).toContain('Not released')

    expect(wrapper.find('[data-test="system-cover"]').attributes('src')).toBe(
      'https://example.com/cover.png',
    )
    expect(wrapper.find('[data-test="module-cover"]').attributes('src')).toBe(
      'https://example.com/core.png',
    )
  })

  it('loads for a non-member without any editing affordances', async () => {
    mockGet.mockResolvedValue({ ok: true, data: { data: makePresentation() } })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="module-edit-gear"]').exists()).toBe(false)
    expect(wrapper.findAll('[aria-label="Edit system"]')).toHaveLength(0)
    expect(wrapper.findAll('[aria-label="Edit Core"]')).toHaveLength(0)
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('shows a not-found message when the presentation cannot be loaded', async () => {
    mockGet.mockRejectedValue(new Error('not found'))

    const { wrapper } = await mountView()

    expect(wrapper.text()).toContain('not available')
  })
})
