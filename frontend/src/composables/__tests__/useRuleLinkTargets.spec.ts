import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('../../__tests__/helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('../../__tests__/helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import { useRuleLinkTargets } from '@/composables/useRuleLinkTargets'
import { useContentStore } from '@/stores/content'
import { contentSource, makeRule } from '../../__tests__/helpers/fakeContentSource'
import type { ModulePermissions, Rule } from '@/types/domain'

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

function rule(id: string, moduleId: string, number: string, sortOrder: number): Rule {
  return makeRule(id, {
    module_id: moduleId,
    number,
    title: `Rule ${number}`,
    sort_order: sortOrder,
    content: '',
  })
}

async function mountTargets() {
  const pinia = createPinia()
  setActivePinia(pinia)

  await contentSource.seedSystem({
    config: { global_rule_numbers: false },
    modules: [
      { id: 'mod1', permissions: draftReader },
      { id: 'mod2', permissions: draftReader },
    ],
  })
  contentSource.seedDraftContent({
    moduleId: 'mod1',
    rules: [rule('mod1-1', 'mod1', '1.1', 0), rule('mod1-2', 'mod1', '1.2', 1)],
  })
  contentSource.seedDraftContent({
    moduleId: 'mod2',
    rules: [rule('mod2-1', 'mod2', '1.1', 0)],
  })
  const contentStore = useContentStore()
  await Promise.all([
    contentStore.fetchRules('sys1', 'mod1'),
    contentStore.fetchRules('sys1', 'mod2'),
  ])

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
    contentSource.reset()
    document.body.replaceChildren()
  })

  it('reads a single Rule reference with the Module context of its container', async () => {
    const { readTarget, resolveTarget } = await mountTargets()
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

  it('lets an explicit Module qualifier win over the container context', async () => {
    const { readTarget, resolveTarget } = await mountTargets()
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

  it('resolves both endpoints of a range through the Rule-reference policy', async () => {
    const { readTarget, resolveTarget } = await mountTargets()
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

  it('reports a link the renderer disabled', async () => {
    const { readTarget } = await mountTargets()
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = '9.9'
    link.dataset['ruleDisabled'] = 'true'
    context('mod1', link)

    expect(readTarget(link)?.disabled).toBe(true)
  })

  it('returns no target outside a Rule link and no resolution for a broken one', async () => {
    const { readTarget, resolveTarget } = await mountTargets()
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

  it('reads only rendered anchors, leaving non-anchor Rule-number elements to their container', async () => {
    const { readTarget } = await mountTargets()
    const span = document.createElement('span')
    span.dataset['ruleNumber'] = '1.1'
    context('mod1', span)
    expect(readTarget(span)).toBeNull()

    const link = document.createElement('a')
    link.dataset['ruleNumber'] = '1.1'
    const child = document.createElement('span')
    link.append(child)
    span.append(link)

    expect(readTarget(child)?.element).toBe(link)
  })
})
