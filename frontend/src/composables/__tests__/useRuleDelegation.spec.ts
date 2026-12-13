import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('../../__tests__/helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('../../__tests__/helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import { useRuleDelegation } from '@/composables/useRuleDelegation'
import { useInteractionStore } from '@/stores/interaction'
import { useContentStore } from '@/stores/content'
import {
  contentSource,
  makeIndexEntry,
  makeRule,
} from '../../__tests__/helpers/fakeContentSource'
import type { IndexEntry, ModulePermissions, Rule } from '@/types/domain'

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

function rule(id: string, number: string, sortOrder: number): Rule {
  return makeRule(id, {
    module_id: 'mod1',
    number,
    title: `Rule ${number}`,
    content: 'Content',
    sort_order: sortOrder,
  })
}

const primaryRule = rule('rule-1', '1.1', 0)
const secondRule = rule('rule-2', '1.2', 1)

async function mountDelegation(indexEntries: IndexEntry[] = []) {
  const pinia = createPinia()
  setActivePinia(pinia)

  await contentSource.seedSystem({
    id: 'sys1',
    config: { global_rule_numbers: true },
    modules: [{ id: 'mod1', permissions: draftReader }],
  })
  contentSource.seedDraftContent({ moduleId: 'mod1', rules: [primaryRule, secondRule] })
  contentSource.seedDraftContent({ moduleId: 'mod1', index: indexEntries })
  const contentStore = useContentStore()
  await Promise.all([
    contentStore.fetchRules('sys1', 'mod1'),
    contentStore.fetchIndexEntries('sys1', 'mod1'),
  ])

  const navigateRule = vi.fn()
  const navigateRange = vi.fn()

  const wrapper = mount(
    defineComponent({
      setup() {
        useRuleDelegation({
          navigateRule,
          navigateRange,
          getIndexEntriesMap: () => contentStore.indexEntriesByTerm,
        })
        return () => h('div')
      },
    }),
    { attachTo: document.body, global: { plugins: [pinia] } },
  )

  return {
    wrapper,
    navigateRule,
    navigateRange,
    interactionStore: useInteractionStore(),
    contentStore,
  }
}

describe('useRuleDelegation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })

  it('does not show hover popups on devices without hover support', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }))
    const { navigateRule, interactionStore } = await mountDelegation()
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = primaryRule.number
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    link.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(navigateRule).toHaveBeenCalledWith(primaryRule)
    expect(interactionStore.popupState.visible).toBe(false)
  })

  it('shows hover popups on devices with hover support', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore } = await mountDelegation()
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = primaryRule.number
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
  })

  it('ignores a disabled link for both hover and click', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { navigateRule, interactionStore } = await mountDelegation()
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = primaryRule.number
    link.dataset['ruleDisabled'] = 'true'
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    link.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.visible).toBe(false)
  })

  it('stops a disabled nested link click from activating its containing control', async () => {
    const { navigateRule } = await mountDelegation()
    const rowActivate = vi.fn()
    const row = document.createElement('button')
    row.addEventListener('click', rowActivate)
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = primaryRule.number
    link.dataset['ruleDisabled'] = 'true'
    row.append(link)
    document.body.append(row)

    link.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(rowActivate).not.toHaveBeenCalled()
    expect(navigateRule).not.toHaveBeenCalled()
  })

  it('ignores a disabled range link for both hover and click', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore } = await mountDelegation()
    const link = document.createElement('a')
    link.dataset['ruleRange'] = '1.1-1.2'
    link.dataset['ruleDisabled'] = 'true'
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    link.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(false)
  })

  it('navigates a range click through the registered range outcome', async () => {
    const { navigateRange, navigateRule } = await mountDelegation()
    const link = document.createElement('a')
    link.dataset['ruleRange'] = '1.1-1.2'
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(navigateRange).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'rule-1' }),
      expect.objectContaining({ id: 'rule-2' }),
    )
    expect(navigateRule).not.toHaveBeenCalled()
  })

  it('leaves clicks inside the popup to the popup', async () => {
    const { navigateRule, navigateRange } = await mountDelegation()
    const overlay = document.createElement('div')
    overlay.dataset['popupOverlay'] = ''
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = primaryRule.number
    overlay.append(link)
    document.body.append(overlay)

    link.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(navigateRule).not.toHaveBeenCalled()
    expect(navigateRange).not.toHaveBeenCalled()
  })

  it('keeps the popup open while hovering inside it', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore } = await mountDelegation()
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = primaryRule.number
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)
    expect(interactionStore.popupState.visible).toBe(true)

    const overlay = document.createElement('div')
    overlay.dataset['popupOverlay'] = ''
    document.body.append(overlay)
    overlay.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(400)

    expect(interactionStore.popupState.visible).toBe(true)
  })

  it('registers the same navigation outcome for popup links until the reader unmounts', async () => {
    const { navigateRule, interactionStore, wrapper } = await mountDelegation()

    interactionStore.navigateRule(primaryRule)
    expect(navigateRule).toHaveBeenCalledWith(primaryRule)

    wrapper.unmount()
    navigateRule.mockClear()

    interactionStore.navigateRule(primaryRule)
    expect(navigateRule).not.toHaveBeenCalled()
  })

  it('shows the whole range from the same Module when hovering a range link', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore } = await mountDelegation()
    const link = document.createElement('a')
    link.dataset['ruleRange'] = '1.1-1.2'
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    const content = interactionStore.popupState.content
    expect(content?.type).toBe('range')
    if (content?.type !== 'range') throw new Error('expected range popup')
    expect(content.rules.map((entry) => entry.id)).toEqual(['rule-1', 'rule-2'])
  })

  it('shows every matching Index entry in an acronym popup', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const entries = [
      makeIndexEntry('entry-1', {
        module_id: 'mod1',
        term: 'FIRE',
        definition: 'First definition.',
      }),
      makeIndexEntry('entry-2', {
        module_id: 'mod1',
        term: 'FIRE',
        definition: 'Second definition.',
      }),
    ]
    const { interactionStore } = await mountDelegation(entries)

    const el = document.createElement('span')
    el.dataset['acronymTerm'] = 'FIRE'
    document.body.append(el)

    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    const content = interactionStore.popupState.content
    expect(content?.type).toBe('acronym')
    if (content?.type !== 'acronym') throw new Error('expected acronym popup')
    expect(content.entries.map((entry) => entry.id)).toEqual(['entry-1', 'entry-2'])
  })
})
