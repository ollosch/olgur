import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import type { DiscoverableSystem } from '@/types/domain'

const { mockPush } = vi.hoisted(() => ({ mockPush: vi.fn() }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
}))

import DiscoverableSystemCard from '@/components/systems/DiscoverableSystemCard.vue'

function makeDiscoverable(overrides: Partial<DiscoverableSystem> = {}): DiscoverableSystem {
  return {
    id: 'sys1',
    slug: 'public-game',
    name: 'Public Game',
    description: 'A game anyone can discover.',
    cover_image: 'https://example.com/cover.png',
    release_summary: {
      released_module_count: 2,
      released_modules: [
        { id: 'mod1', slug: 'core', name: 'Core', is_core: true },
        { id: 'mod2', slug: 'expansion', name: 'Expansion', is_core: false },
      ],
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

describe('DiscoverableSystemCard', () => {
  beforeEach(() => {
    mockPush.mockReset()
  })

  it('renders the name, description, image, and release summary', () => {
    const wrapper = mount(DiscoverableSystemCard, {
      props: { system: makeDiscoverable() },
    })

    expect(wrapper.text()).toContain('Public Game')
    expect(wrapper.text()).toContain('A game anyone can discover.')
    expect(wrapper.text()).toContain('2 modules released')
    expect(wrapper.text()).toContain('Released: Core, Expansion')
    expect(wrapper.find('img').attributes('src')).toBe('https://example.com/cover.png')
  })

  it('omits the image and description when they are absent', () => {
    const wrapper = mount(DiscoverableSystemCard, {
      props: {
        system: makeDiscoverable({
          description: null,
          cover_image: null,
          release_summary: { released_module_count: 1, released_modules: [] },
        }),
      },
    })

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain('1 module released')
  })

  it('navigates to the system presentation when clicked', async () => {
    const wrapper = mount(DiscoverableSystemCard, {
      props: { system: makeDiscoverable() },
    })

    await wrapper.trigger('click')

    expect(mockPush).toHaveBeenCalledWith({
      name: 'system-presentation',
      params: { systemId: 'sys1' },
    })
  })
})
