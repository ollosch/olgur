import { defineComponent, h, nextTick } from 'vue'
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
import { useAppSettingsStore } from '@/stores/appSettings'
import RulePopupOverlay from '@/components/RulePopupOverlay.vue'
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
    pinia,
    wrapper,
    navigateRule,
    navigateRange,
    interactionStore: useInteractionStore(),
    contentStore,
  }
}

function ruleLink(number = primaryRule.number): HTMLAnchorElement {
  const link = document.createElement('a')
  link.dataset['ruleNumber'] = number
  return link
}

function rangeLink(range = '1.1-1.2'): HTMLAnchorElement {
  const link = document.createElement('a')
  link.dataset['ruleRange'] = range
  return link
}

function acronymTerm(term = 'FIRE'): HTMLSpanElement {
  const el = document.createElement('span')
  el.dataset['acronymTerm'] = term
  return el
}

function pointerDown(element: EventTarget, pointerType: 'touch' | 'pen' | 'mouse'): PointerEvent {
  const event = new PointerEvent('pointerdown', {
    bubbles: true,
    cancelable: true,
    pointerType,
  })
  element.dispatchEvent(event)
  return event
}

describe('useRuleDelegation', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })

  it('keeps desktop hover timing and direct click navigation regardless of hover media capability', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }))
    const { navigateRule, interactionStore } = await mountDelegation()
    const link = ruleLink()
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(149)
    expect(interactionStore.popupState.visible).toBe(false)
    vi.advanceTimersByTime(1)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toMatchObject({
      type: 'rule',
      rule: expect.objectContaining({ id: primaryRule.id }),
    })

    link.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(navigateRule).toHaveBeenCalledWith(primaryRule)
    expect(interactionStore.popupState.visible).toBe(false)
  })

  it('shows hover popups on devices with hover support', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore } = await mountDelegation()
    const link = ruleLink()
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

  it('opens a Rule popup immediately on touch tap without navigating and Open navigates', async () => {
    const { pinia, navigateRule, interactionStore } = await mountDelegation()
    const link = ruleLink()
    document.body.append(link)

    const tap = pointerDown(link, 'touch')
    expect(tap.defaultPrevented).toBe(true)

    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.visible).toBe(true)
    const content = interactionStore.popupState.content
    expect(content?.type).toBe('rule')
    if (content?.type !== 'rule') throw new Error('expected rule popup')
    expect(content.rule.id).toBe(primaryRule.id)

    const popup = mount(RulePopupOverlay, {
      global: { plugins: [pinia], stubs: { Teleport: true } },
    })
    await nextTick()
    const openButton = popup.findAll('button').find((button) => button.text() === 'Open')
    expect(openButton).toBeDefined()
    await openButton!.trigger('click')

    expect(navigateRule).toHaveBeenCalledWith(primaryRule)
    expect(interactionStore.popupState.visible).toBe(false)
  })

  it('opens a range popup immediately on pen tap without navigating and Open range navigates', async () => {
    const { pinia, navigateRange, interactionStore } = await mountDelegation()
    const link = rangeLink()
    document.body.append(link)

    pointerDown(link, 'pen')

    expect(navigateRange).not.toHaveBeenCalled()
    expect(interactionStore.popupState.visible).toBe(true)
    const content = interactionStore.popupState.content
    expect(content?.type).toBe('range')
    if (content?.type !== 'range') throw new Error('expected range popup')
    expect(content.rules.map((entry) => entry.id)).toEqual(['rule-1', 'rule-2'])

    const popup = mount(RulePopupOverlay, {
      global: { plugins: [pinia], stubs: { Teleport: true } },
    })
    await nextTick()
    const openButton = popup.findAll('button').find((button) => button.text() === 'Open range')
    expect(openButton).toBeDefined()
    await openButton!.trigger('click')

    expect(navigateRange).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'rule-1' }),
      expect.objectContaining({ id: 'rule-2' }),
    )
    expect(interactionStore.popupState.visible).toBe(false)
  })

  it.each(['touch', 'pen'] as const)(
    'opens matching Index entries immediately on %s tap of an acronym',
    async (pointerType) => {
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
      const el = acronymTerm()
      document.body.append(el)

      pointerDown(el, pointerType)

      expect(interactionStore.popupState.visible).toBe(true)
      const content = interactionStore.popupState.content
      expect(content?.type).toBe('acronym')
      if (content?.type !== 'acronym') throw new Error('expected acronym popup')
      expect(content.entries.map((entry) => entry.id)).toEqual(['entry-1', 'entry-2'])
    },
  )

  it('leaves acronym taps inert when acronym popups are disabled while Rule popups still work', async () => {
    const entries = [
      makeIndexEntry('entry-1', {
        module_id: 'mod1',
        term: 'FIRE',
        definition: 'First definition.',
      }),
    ]
    const { interactionStore } = await mountDelegation(entries)
    useAppSettingsStore().acronymPopups = false
    const el = acronymTerm()
    const link = ruleLink()
    document.body.append(el, link)

    pointerDown(el, 'touch')

    expect(interactionStore.popupState.visible).toBe(false)

    pointerDown(link, 'touch')

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content?.type).toBe('rule')
  })

  it('uses pointer type on hybrid devices without disabling touch behind a hover check', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { navigateRange, interactionStore } = await mountDelegation()
    const link = ruleLink()
    const otherLink = rangeLink()
    document.body.append(link, otherLink)

    pointerDown(link, 'touch')
    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content?.type).toBe('rule')

    otherLink.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)
    expect(interactionStore.popupState.content?.type).toBe('range')

    otherLink.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(navigateRange).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'rule-1' }),
      expect.objectContaining({ id: 'rule-2' }),
    )
  })

  it('ignores synthesized mouse events after a touch tap without duplicate opens or navigation', async () => {
    const { navigateRule, interactionStore } = await mountDelegation()
    const link = ruleLink()
    document.body.append(link)

    pointerDown(link, 'touch')
    expect(interactionStore.popupState.visible).toBe(true)
    const openedContent = interactionStore.popupState.content

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    link.dispatchEvent(click)

    expect(navigateRule).not.toHaveBeenCalled()
    expect(click.defaultPrevented).toBe(true)
    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toBe(openedContent)
  })

  it('dismisses on an outside touch pointerdown and Escape while staying open on overlay taps', async () => {
    const { interactionStore } = await mountDelegation()
    const link = ruleLink()
    const overlay = document.createElement('div')
    overlay.dataset['popupOverlay'] = ''
    document.body.append(link, overlay)

    pointerDown(link, 'touch')
    expect(interactionStore.popupState.visible).toBe(true)

    pointerDown(overlay, 'touch')
    expect(interactionStore.popupState.visible).toBe(true)

    pointerDown(document.body, 'touch')
    expect(interactionStore.popupState.visible).toBe(false)

    pointerDown(link, 'touch')
    expect(interactionStore.popupState.visible).toBe(true)
    pointerDown(document.body, 'mouse')
    expect(interactionStore.popupState.visible).toBe(false)

    pointerDown(link, 'touch')
    expect(interactionStore.popupState.visible).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(interactionStore.popupState.visible).toBe(false)
  })

  it('preserves viewport clamping and above/below placement for touch popups', async () => {
    const { interactionStore } = await mountDelegation()
    const link = ruleLink()
    document.body.append(link)

    link.getBoundingClientRect = () =>
      ({
        left: window.innerWidth - 50,
        top: 700,
        bottom: 740,
        right: window.innerWidth,
        width: 50,
        height: 40,
        x: window.innerWidth - 50,
        y: 700,
        toJSON: () => ({}),
      }) as DOMRect
    pointerDown(link, 'touch')
    expect(interactionStore.popupState.above).toBe(true)
    expect(interactionStore.popupState.y).toBe(694)
    expect(interactionStore.popupState.x).toBe(Math.max(8, window.innerWidth - 320 - 16))

    link.getBoundingClientRect = () =>
      ({
        left: 40,
        top: 100,
        bottom: 140,
        right: 90,
        width: 50,
        height: 40,
        x: 40,
        y: 100,
        toJSON: () => ({}),
      }) as DOMRect
    pointerDown(link, 'touch')
    expect(interactionStore.popupState.above).toBe(false)
    expect(interactionStore.popupState.y).toBe(146)
    expect(interactionStore.popupState.x).toBe(40)
  })
})
