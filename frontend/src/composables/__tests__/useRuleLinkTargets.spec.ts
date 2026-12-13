import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// ─── Mock useApi for all stores that import it ────────────────────────────────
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

import { useRuleLinkTargets } from '@/composables/useRuleLinkTargets'
import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import type { Module, Rule, System } from '@/types/domain'

function makeSystem(): System {
  return {
    id: 'sys1',
    slug: 'sys1',
    name: 'System',
    description: null,
    config: {
      global_rule_numbers: false,
      sort_rules_by: 'number',
      toc_depth: 3,
      proofread_threshold: 3,
      cover_image: null,
    },
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeModule(id: string): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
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
      'content.proofread': false,
      'version.publish': false,
      'version.amend_latest': false,
      'subscription.manage': false,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeRule(id: string, moduleId: string, number: string, sortOrder: number): Rule {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    number,
    title: `Rule ${number}`,
    content: '',
    sort_order: sortOrder,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function mountTargets() {
  const pinia = createPinia()
  setActivePinia(pinia)

  const systemStore = useSystemStore()
  const contentStore = useContentStore()
  systemStore.currentSystem = makeSystem()
  systemStore.modulesBySystem['sys1'] = [makeModule('mod1'), makeModule('mod2')]
  contentStore.rulesByModule['mod1'] = [
    makeRule('mod1-1', 'mod1', '1.1', 0),
    makeRule('mod1-2', 'mod1', '1.2', 1),
  ]
  contentStore.rulesByModule['mod2'] = [makeRule('mod2-1', 'mod2', '1.1', 0)]

  let targets!: ReturnType<typeof useRuleLinkTargets>
  mount(
    defineComponent({
      setup() {
        targets = useRuleLinkTargets()
        return () => h('div')
      },
    }),
    { global: { plugins: [pinia] } },
  )

  return targets
}

function context(moduleId: string, link: HTMLElement): HTMLElement {
  const container = document.createElement('div')
  container.dataset['ruleContext'] = moduleId
  container.append(link)
  document.body.append(container)
  return container
}

describe('useRuleLinkTargets', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    document.body.replaceChildren()
  })

  it('reads a single Rule reference with the Module context of its container', () => {
    const { readTarget, resolveTarget } = mountTargets()
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = '1.1'
    context('mod1', link)

    const target = readTarget(link)
    expect(target).not.toBeNull()
    expect(target?.kind).toBe('rule')
    expect(target?.reference).toBe('1.1')
    expect(target?.context).toEqual({ moduleId: 'mod1' })
    expect(target?.disabled).toBe(false)

    const resolution = resolveTarget(target!)
    expect(resolution).toEqual({ kind: 'rule', rule: expect.objectContaining({ id: 'mod1-1' }) })
  })

  it('lets an explicit Module qualifier win over the container context', () => {
    const { readTarget, resolveTarget } = mountTargets()
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = '1.1'
    link.dataset['ruleModule'] = 'mod2'
    context('mod1', link)

    const target = readTarget(link)
    expect(target?.context).toEqual({ moduleSlug: 'mod2', moduleId: 'mod1' })
    expect(resolveTarget(target!)).toEqual({
      kind: 'rule',
      rule: expect.objectContaining({ id: 'mod2-1' }),
    })
  })

  it('resolves both endpoints of a range through the Rule-reference policy', () => {
    const { readTarget, resolveTarget } = mountTargets()
    const link = document.createElement('a')
    link.dataset['ruleRange'] = '1.1-1.2'
    context('mod1', link)

    const target = readTarget(link)
    expect(target?.kind).toBe('range')

    expect(resolveTarget(target!)).toEqual({
      kind: 'range',
      from: expect.objectContaining({ id: 'mod1-1' }),
      to: expect.objectContaining({ id: 'mod1-2' }),
    })
  })

  it('reports a link the renderer disabled', () => {
    const { readTarget } = mountTargets()
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = '9.9'
    link.dataset['ruleDisabled'] = 'true'
    context('mod1', link)

    expect(readTarget(link)?.disabled).toBe(true)
  })

  it('returns no target outside a Rule link and no resolution for a broken one', () => {
    const { readTarget, resolveTarget } = mountTargets()
    const plain = document.createElement('span')
    context('mod1', plain)
    expect(readTarget(plain)).toBeNull()

    const broken = document.createElement('a')
    broken.dataset['ruleNumber'] = '9.9'
    context('mod1', broken)

    const target = readTarget(broken)!
    expect(target.disabled).toBe(false)
    expect(resolveTarget(target)).toBeNull()
  })
})
