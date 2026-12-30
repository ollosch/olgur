import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'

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

import RuleDetailView from '@/views/RuleDetailView.vue'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import { contentSource, makeMembership, makeRule } from './helpers/fakeContentSource'
import type { ModulePermissions, Rule } from '@/types/domain'

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

const modules = [{ id: 'core', permissions: draftReader, isCore: true, sortOrder: 0 }]

function makeRuleFixture(
  id: string,
  number: string,
  title: string,
  overrides: Partial<Rule> = {},
): Rule {
  return makeRule(id, {
    module_id: 'core',
    number,
    title,
    content: `${title} body`,
    ...overrides,
  })
}

async function mountAtRule(
  ruleId: string,
  tocDepth: number,
  options: { query?: string; navigate?: (router: Router) => Promise<void> } = {},
) {
  await contentSource.seedSystem({
    modules,
    config: { global_rule_numbers: false, toc_depth: tocDepth },
  })
  useMembershipStore().setMembership('sys1', makeMembership('sys1', { selected_module_id: 'core' }))

  contentSource.seedDraftContent({
    moduleId: 'core',
    rules: [
      makeRuleFixture('root', '1', 'Root Chapter', { content: 'Root body', sort_order: 0 }),
      makeRuleFixture('child', '1.1', 'Child Chapter', {
        parent_id: 'root',
        content: 'Child body',
        sort_order: 0,
      }),
      makeRuleFixture('leaf', '1.1.1', 'Leaf Rule', {
        parent_id: 'child',
        content: 'Leaf body',
        sort_order: 0,
      }),
    ],
  })

  const contentStore = useContentStore()
  await Promise.all([
    contentStore.fetchRules('sys1', 'core'),
    contentStore.fetchIndexEntries('sys1', 'core'),
  ])

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      {
        path: '/systems/:systemId',
        name: 'system',
        component: { template: '<div />' },
      },
      {
        path: '/systems/:systemId/rule/:ruleId',
        name: 'system-rule',
        component: RuleDetailView,
      },
    ],
  })
  if (options.navigate) {
    await options.navigate(router)
  } else {
    await router.push(`/systems/sys1/rule/${ruleId}${options.query ?? ''}`)
  }
  await router.isReady()

  const wrapper = mount(RuleDetailView, { global: { plugins: [router] } })
  await flushPromises()

  return { wrapper, router }
}

describe('RuleDetailView TOC depth', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
    Element.prototype.scrollTo = vi.fn()
  })

  it('toc_depth 0 shows one level of child titles at the root and full content below it', async () => {
    const { wrapper, router } = await mountAtRule('root', 0)

    expect(wrapper.text()).toContain('Child Chapter')
    expect(wrapper.text()).toContain('1.1')
    expect(wrapper.text()).not.toContain('Root body')
    expect(wrapper.text()).not.toContain('Leaf Rule')

    await router.push('/systems/sys1/rule/child')
    await flushPromises()

    expect(wrapper.text()).toContain('Child body')
    expect(wrapper.text()).toContain('Leaf Rule')
    expect(wrapper.text()).toContain('Leaf body')

    await router.push('/systems/sys1/rule/leaf')
    await flushPromises()

    expect(wrapper.text()).toContain('Leaf Rule')
    expect(wrapper.text()).toContain('Leaf body')
  })

  it('toc_depth 1 shows two levels of titles before full content', async () => {
    const { wrapper, router } = await mountAtRule('root', 1)

    expect(wrapper.text()).toContain('Child Chapter')
    expect(wrapper.text()).not.toContain('Root body')
    expect(wrapper.text()).not.toContain('Leaf Rule')

    await router.push('/systems/sys1/rule/child')
    await flushPromises()

    expect(wrapper.text()).toContain('Leaf Rule')
    expect(wrapper.text()).not.toContain('Child body')
    expect(wrapper.text()).not.toContain('Leaf body')

    await router.push('/systems/sys1/rule/leaf')
    await flushPromises()

    expect(wrapper.text()).toContain('Leaf Rule')
    expect(wrapper.text()).toContain('Leaf body')
  })

})

describe('RuleDetailView history navigation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
    Element.prototype.scrollTo = vi.fn()
  })

  it('renders icon-only Back and Forward controls with accessible names and tooltips', async () => {
    const { wrapper } = await mountAtRule('child', 0)

    const back = wrapper.find('button[aria-label="Back"]')
    const forward = wrapper.find('button[aria-label="Forward"]')

    expect(back.exists()).toBe(true)
    expect(back.attributes('title')).toBe('Back')
    expect(back.find('svg').exists()).toBe(true)
    expect(back.text()).toBe('')

    expect(forward.exists()).toBe(true)
    expect(forward.attributes('title')).toBe('Forward')
    expect(forward.find('svg').exists()).toBe(true)
    expect(forward.text()).toBe('')
  })

  it('renders the same icon-only history controls in range mode', async () => {
    const { wrapper } = await mountAtRule('root', 0, { query: '?to=leaf' })

    expect(wrapper.text()).toContain('3 rules')

    const back = wrapper.find('button[aria-label="Back"]')
    const forward = wrapper.find('button[aria-label="Forward"]')

    expect(back.exists()).toBe(true)
    expect(back.attributes('title')).toBe('Back')
    expect(back.find('svg').exists()).toBe(true)
    expect(back.text()).toBe('')

    expect(forward.exists()).toBe(true)
    expect(forward.attributes('title')).toBe('Forward')
    expect(forward.find('svg').exists()).toBe(true)
    expect(forward.text()).toBe('')
    expect(forward.attributes('disabled')).toBeDefined()
  })

  it('mutes Forward at the end of history and re-enables it after navigating back', async () => {
    const { wrapper, router } = await mountAtRule('root', 0)
    const forward = () => wrapper.find('button[aria-label="Forward"]')

    expect(forward().attributes('disabled')).toBeDefined()

    await router.push('/systems/sys1/rule/child')
    await flushPromises()
    expect(forward().attributes('disabled')).toBeDefined()

    await router.back()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/systems/sys1/rule/root')
    expect(forward().attributes('disabled')).toBeUndefined()

    await forward().trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/systems/sys1/rule/child')
    expect(forward().attributes('disabled')).toBeDefined()
  })

  it('does not navigate when Forward is disabled and clears forward history on a new push', async () => {
    const { wrapper, router } = await mountAtRule('root', 0)
    const forward = () => wrapper.find('button[aria-label="Forward"]')

    await forward().trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/systems/sys1/rule/root')

    await router.push('/systems/sys1/rule/child')
    await flushPromises()
    await router.back()
    await flushPromises()
    expect(forward().attributes('disabled')).toBeUndefined()

    await router.push('/systems/sys1/rule/leaf')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/systems/sys1/rule/leaf')
    expect(forward().attributes('disabled')).toBeDefined()
  })

  it('enlarges breadcrumb links and navigates when a clickable segment is clicked', async () => {
    const { wrapper, router } = await mountAtRule('leaf', 0)
    const nav = wrapper.find('nav[aria-label="Rule breadcrumb"]')

    expect(nav.exists()).toBe(true)
    expect(nav.classes()).toContain('text-sm')

    const links = nav.findAll('[data-test="rule-breadcrumb-link"]')
    expect(links).toHaveLength(2)
    for (const link of links) {
      expect(link.classes()).toContain('hover:bg-accent')
      expect(link.classes()).toContain('px-2')
      expect(link.classes()).toContain('py-1')
    }

    const current = nav.find('[data-test="rule-breadcrumb-current"]')
    expect(current.element.tagName).toBe('SPAN')
    expect(current.attributes('aria-current')).toBe('page')
    expect(nav.findAll('button')).toHaveLength(2)

    await links[1]!.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/systems/sys1/rule/child')
  })

  it('enables Forward after navigating back to a page visited before the view mounted', async () => {
    const { wrapper, router } = await mountAtRule('child', 0, {
      navigate: async (r) => {
        await r.push('/systems/sys1/rule/root')
        await r.push('/systems/sys1/rule/child')
      },
    })
    const forward = wrapper.find('button[aria-label="Forward"]')

    expect(router.currentRoute.value.fullPath).toBe('/systems/sys1/rule/child')
    expect(forward.attributes('disabled')).toBeDefined()

    await router.back()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/systems/sys1/rule/root')
    expect(forward.attributes('disabled')).toBeUndefined()

    await forward.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/systems/sys1/rule/child')
    expect(forward.attributes('disabled')).toBeDefined()
  })

})
