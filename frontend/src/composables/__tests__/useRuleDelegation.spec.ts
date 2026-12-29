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
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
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
const mountedDelegations: Array<() => void> = []

async function mountDelegation(
  indexEntries: IndexEntry[] = [],
  rules: Rule[] = [primaryRule, secondRule],
) {
  const pinia = createPinia()
  setActivePinia(pinia)

  await contentSource.seedSystem({
    id: 'sys1',
    config: { global_rule_numbers: true },
    modules: [{ id: 'mod1', permissions: draftReader }],
  })
  contentSource.seedDraftContent({ moduleId: 'mod1', rules })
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
  let unmounted = false
  const unmount = (): void => {
    if (unmounted) return
    unmounted = true
    wrapper.unmount()
  }
  mountedDelegations.push(unmount)

  return {
    pinia,
    wrapper,
    unmount,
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
    for (const unmount of mountedDelegations.splice(0)) unmount()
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

  it('shows an unavailable message for a disabled rule link on hover and click without navigating', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { navigateRule, interactionStore } = await mountDelegation()
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = primaryRule.number
    link.dataset['ruleDisabled'] = 'true'
    link.dataset['ruleState'] = 'unavailable'
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(149)
    expect(interactionStore.popupState.visible).toBe(false)
    vi.advanceTimersByTime(1)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
  })

  it('stops a disabled nested link click from activating its containing control and explains why', async () => {
    const { interactionStore, navigateRule } = await mountDelegation()
    const rowActivate = vi.fn()
    const row = document.createElement('button')
    row.addEventListener('click', rowActivate)
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = primaryRule.number
    link.dataset['ruleDisabled'] = 'true'
    link.dataset['ruleState'] = 'unavailable'
    row.append(link)
    document.body.append(row)

    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))

    expect(rowActivate).not.toHaveBeenCalled()
    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
  })

  it('shows an unavailable message for a disabled range link on hover and click without navigating', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore, navigateRange, navigateRule } = await mountDelegation()
    const link = document.createElement('a')
    link.dataset['ruleRange'] = '1.1-1.2'
    link.dataset['ruleDisabled'] = 'true'
    link.dataset['ruleState'] = 'unavailable'
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(navigateRange).not.toHaveBeenCalled()
    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
  })

  it.each(['touch', 'pen'] as const)(
    'opens an unavailable message immediately on %s tap of a disabled rule link',
    async (pointerType) => {
      const { interactionStore, navigateRule } = await mountDelegation()
      const link = document.createElement('a')
      link.dataset['ruleNumber'] = primaryRule.number
      link.dataset['ruleDisabled'] = 'true'
      link.dataset['ruleState'] = 'unavailable'
      document.body.append(link)

      const tap = pointerDown(link, pointerType)

      expect(tap.defaultPrevented).toBe(true)
      expect(navigateRule).not.toHaveBeenCalled()
      expect(interactionStore.popupState.visible).toBe(true)
      expect(interactionStore.popupState.content).toEqual({
        type: 'message',
        message: 'Rule unavailable.',
      })
    },
  )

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

  it('ignores an active Rule or range click whose default was already prevented by another handler', async () => {
    const { navigateRule, navigateRange } = await mountDelegation()
    const ruleAnchor = ruleLink()
    const rangeAnchor = rangeLink()
    ruleAnchor.addEventListener('click', (event) => event.preventDefault())
    rangeAnchor.addEventListener('click', (event) => event.preventDefault())
    document.body.append(ruleAnchor, rangeAnchor)

    const ruleClick = new MouseEvent('click', { bubbles: true, cancelable: true })
    ruleAnchor.dispatchEvent(ruleClick)
    const rangeClick = new MouseEvent('click', { bubbles: true, cancelable: true })
    rangeAnchor.dispatchEvent(rangeClick)

    expect(ruleClick.defaultPrevented).toBe(true)
    expect(rangeClick.defaultPrevented).toBe(true)
    expect(navigateRule).not.toHaveBeenCalled()
    expect(navigateRange).not.toHaveBeenCalled()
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
    const { navigateRule, interactionStore, unmount } = await mountDelegation()

    interactionStore.navigateRule(primaryRule)
    expect(navigateRule).toHaveBeenCalledWith(primaryRule)

    unmount()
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

  it('shows unavailable for a reversed live range without an unordered slice or navigation', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore, navigateRange, navigateRule } = await mountDelegation()
    const link = rangeLink('1.2-1.1')
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    interactionStore.dismiss()
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(navigateRange).not.toHaveBeenCalled()
    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
  })

  it('shows unavailable for an orphan live range without a popup slice or navigation', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const orphanRule = makeRule('orphan', {
      module_id: 'mod1',
      number: '1.9',
      title: 'Orphan',
      content: 'Content',
      parent_id: 'missing-parent',
      sort_order: 2,
    })
    const { interactionStore, navigateRange, navigateRule } = await mountDelegation(
      [],
      [primaryRule, secondRule, orphanRule],
    )
    const link = rangeLink('1.1-1.9')
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    interactionStore.dismiss()
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(navigateRange).not.toHaveBeenCalled()
    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
  })

  it('shows every top-level matching Index entry in an acronym popup and excludes nested entries', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const entries = [
      makeIndexEntry('entry-1', {
        module_id: 'mod1',
        term: 'FIRE',
        definition: 'First definition.',
      }),
      makeIndexEntry('entry-nested', {
        module_id: 'mod1',
        term: 'FIRE',
        parent_id: 'entry-1',
        definition: 'Nested definition.',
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

  it('excludes hidden Index entries from acronym popups while keeping visible duplicates', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const entries = [
      makeIndexEntry('entry-hidden', {
        module_id: 'mod1',
        term: 'FIRE',
        definition: '   ',
        notes: '  ',
        relations: { rule_refs: [' '], see_also: ['\t'] },
      }),
      makeIndexEntry('entry-visible-1', {
        module_id: 'mod1',
        term: 'FIRE',
        definition: 'First definition.',
      }),
      makeIndexEntry('entry-visible-2', {
        module_id: 'mod1',
        term: 'FIRE',
        definition: 'Second definition.',
      }),
    ]
    const { interactionStore } = await mountDelegation(entries)
    const el = acronymTerm('FIRE')
    document.body.append(el)

    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    const content = interactionStore.popupState.content
    expect(content?.type).toBe('acronym')
    if (content?.type !== 'acronym') throw new Error('expected acronym popup')
    expect(content.entries.map((entry) => entry.id)).toEqual([
      'entry-visible-1',
      'entry-visible-2',
    ])

    interactionStore.dismiss()
    pointerDown(el, 'touch')
    const touchContent = interactionStore.popupState.content
    expect(touchContent?.type).toBe('acronym')
    if (touchContent?.type !== 'acronym') throw new Error('expected acronym popup')
    expect(touchContent.entries.map((entry) => entry.id)).toEqual([
      'entry-visible-1',
      'entry-visible-2',
    ])
  })

  it('shows the missing Index entry message when only hidden entries match an acronym', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const entries = [
      makeIndexEntry('entry-hidden', {
        module_id: 'mod1',
        term: 'FIRE',
        definition: ' ',
        notes: null,
        relations: null,
      }),
    ]
    const { interactionStore } = await mountDelegation(entries)
    const el = acronymTerm('FIRE')
    document.body.append(el)

    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'No Index entry found for `FIRE`',
    })
  })

  it('shows the missing Index entry message when only nested entries match an acronym', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const entries = [
      makeIndexEntry('entry-root', {
        module_id: 'mod1',
        term: 'Combat',
        definition: 'Root definition.',
      }),
      makeIndexEntry('entry-nested', {
        module_id: 'mod1',
        term: 'FIRE',
        parent_id: 'entry-root',
        definition: 'Nested definition.',
      }),
    ]
    const { interactionStore } = await mountDelegation(entries)
    const el = acronymTerm('FIRE')
    document.body.append(el)

    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'No Index entry found for `FIRE`',
    })
  })

  it('shows a missing Index entry message for an acronym on hover and renders it in the popup overlay', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { pinia, interactionStore } = await mountDelegation()
    const el = acronymTerm('FIRE')
    document.body.append(el)

    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(149)
    expect(interactionStore.popupState.visible).toBe(false)
    vi.advanceTimersByTime(1)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'No Index entry found for `FIRE`',
    })

    const popup = mount(RulePopupOverlay, {
      global: { plugins: [pinia], stubs: { Teleport: true } },
    })
    await nextTick()

    expect(popup.find('[data-popup-overlay]').exists()).toBe(true)
    expect(popup.text()).toContain('No Index entry found for `FIRE`')
  })

  it.each(['touch', 'pen'] as const)(
    'opens a missing Index entry message immediately on %s tap of an acronym',
    async (pointerType) => {
      const { interactionStore } = await mountDelegation()
      const el = acronymTerm('FIRE')
      document.body.append(el)

      pointerDown(el, pointerType)

      expect(interactionStore.popupState.visible).toBe(true)
      expect(interactionStore.popupState.content).toEqual({
        type: 'message',
        message: 'No Index entry found for `FIRE`',
      })
    },
  )

  it('keeps a missing acronym inert on hover and tap when acronym popups are disabled', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore } = await mountDelegation()
    useAppSettingsStore().acronymPopups = false
    const el = acronymTerm('FIRE')
    document.body.append(el)

    pointerDown(el, 'touch')
    expect(interactionStore.popupState.visible).toBe(false)
    expect(interactionStore.popupState.content).toBeNull()

    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)
    expect(interactionStore.popupState.visible).toBe(false)
    expect(interactionStore.popupState.content).toBeNull()
  })

  it('explains an unresolved rule link on hover, touch and click without navigating', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore, navigateRule } = await mountDelegation()
    const link = ruleLink('9.9')
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    interactionStore.dismiss()
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    interactionStore.dismiss()
    pointerDown(link, 'touch')
    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
  })

  it('explains an unresolved range link on hover and touch without navigating', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore, navigateRange } = await mountDelegation()
    const link = rangeLink('1.1-9.9')
    document.body.append(link)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    interactionStore.dismiss()
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(navigateRange).not.toHaveBeenCalled()
    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    interactionStore.dismiss()
    pointerDown(link, 'pen')
    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
  })

  it.each([
    ['error', 'Rule unavailable: content failed to load.'],
    ['ambiguous', 'Rule unavailable: rule number is ambiguous across Modules.'],
  ] as const)(
    'shows a state-specific unavailable message for a %s link',
    async (state, message) => {
      const { interactionStore } = await mountDelegation()
      const link = document.createElement('a')
      link.dataset['ruleNumber'] = primaryRule.number
      link.dataset['ruleDisabled'] = 'true'
      link.dataset['ruleState'] = state
      document.body.append(link)

      pointerDown(link, 'touch')

      expect(interactionStore.popupState.content).toEqual({ type: 'message', message })
    },
  )

  it('shows the unavailable message for a broken link inside an Index entry on hover and touch', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { pinia, interactionStore, navigateRule } = await mountDelegation()
    const entry = makeIndexEntry('idx-broken', {
      module_id: 'mod1',
      term: 'Damaged',
      definition: '',
      relations: { rule_refs: ['9.9'] },
    })
    const wrapper = mount(IndexEntryResult, {
      props: { entry },
      global: { plugins: [pinia] },
      attachTo: document.body,
    })
    const broken = wrapper.find('a[data-rule-number="9.9"]')
    expect(broken.attributes('data-rule-disabled')).toBe('true')

    broken.element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    interactionStore.dismiss()
    pointerDown(broken.element, 'touch')
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    broken.element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
    wrapper.unmount()
  })

  it('shows the unavailable message for broken links inside popup content on hover and touch', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore, navigateRule } = await mountDelegation()
    const overlay = document.createElement('div')
    overlay.dataset['popupOverlay'] = ''
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = '9.9'
    link.dataset['ruleDisabled'] = 'true'
    link.dataset['ruleState'] = 'unavailable'
    overlay.append(link)
    document.body.append(overlay)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    interactionStore.dismiss()
    pointerDown(link, 'pen')
    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
  })

  it('shows the unavailable message for an unresolved link inside popup content', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { interactionStore, navigateRule } = await mountDelegation()
    const overlay = document.createElement('div')
    overlay.dataset['popupOverlay'] = ''
    const link = document.createElement('a')
    link.dataset['ruleNumber'] = '9.9'
    overlay.append(link)
    document.body.append(overlay)

    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    vi.advanceTimersByTime(150)

    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })

    interactionStore.dismiss()
    pointerDown(link, 'touch')
    expect(interactionStore.popupState.visible).toBe(true)
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
    expect(navigateRule).not.toHaveBeenCalled()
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

  it.each(['touch', 'pen'] as const)(
    'keeps a %s tap on an acronym inside a clickable row from activating the row',
    async (pointerType) => {
      const entries = [
        makeIndexEntry('entry-1', {
          module_id: 'mod1',
          term: 'FIRE',
          definition: 'Fire definition.',
        }),
      ]
      const { interactionStore } = await mountDelegation(entries)
      const rowClick = vi.fn()
      const row = document.createElement('button')
      row.addEventListener('click', rowClick)
      const el = acronymTerm('FIRE')
      row.append(el)
      document.body.append(row)

      const tap = pointerDown(el, pointerType)
      expect(tap.defaultPrevented).toBe(true)
      expect(interactionStore.popupState.visible).toBe(true)
      expect(interactionStore.popupState.content?.type).toBe('acronym')

      const click = new MouseEvent('click', { bubbles: true, cancelable: true })
      el.dispatchEvent(click)

      expect(click.defaultPrevented).toBe(true)
      expect(rowClick).not.toHaveBeenCalled()
      expect(interactionStore.popupState.visible).toBe(true)
    },
  )

  it.each(['touch', 'pen'] as const)(
    'does not duplicate an open or navigation for a synthesized %s-pointer click after a tap',
    async (pointerType) => {
      const entries = [
        makeIndexEntry('entry-1', {
          module_id: 'mod1',
          term: 'FIRE',
          definition: 'Fire definition.',
        }),
      ]
      const { interactionStore, navigateRule } = await mountDelegation(entries)
      const link = ruleLink()
      const acronym = acronymTerm('FIRE')
      document.body.append(link, acronym)

      pointerDown(link, pointerType)
      const openedRule = interactionStore.popupState.content
      const ruleClick = new PointerEvent('click', {
        bubbles: true,
        cancelable: true,
        pointerType,
      })
      link.dispatchEvent(ruleClick)

      expect(ruleClick.defaultPrevented).toBe(true)
      expect(navigateRule).not.toHaveBeenCalled()
      expect(interactionStore.popupState.content).toBe(openedRule)

      pointerDown(acronym, pointerType)
      const openedAcronym = interactionStore.popupState.content
      const acronymClick = new PointerEvent('click', {
        bubbles: true,
        cancelable: true,
        pointerType,
      })
      acronym.dispatchEvent(acronymClick)

      expect(acronymClick.defaultPrevented).toBe(true)
      expect(interactionStore.popupState.content).toBe(openedAcronym)
    },
  )

  it('lets the popup overlay handle a disabled link click in place without repositioning', async () => {
    const { pinia, interactionStore, navigateRule } = await mountDelegation()
    const displayed = makeRule('rule-display', {
      module_id: 'mod1',
      number: '1.1',
      title: 'Displayed Rule',
      content: 'See {{L:9.9}}',
    })
    interactionStore.popupState = {
      visible: true,
      content: { type: 'rule', rule: displayed },
      x: 42,
      y: 84,
      above: false,
    }
    const popup = mount(RulePopupOverlay, {
      global: { plugins: [pinia], stubs: { Teleport: true } },
      attachTo: document.body,
    })
    await nextTick()

    const broken = popup.find('a[data-rule-number="9.9"]')
    expect(broken.exists()).toBe(true)
    broken.element.getBoundingClientRect = () =>
      ({
        left: 300,
        top: 400,
        bottom: 420,
        right: 320,
        width: 20,
        height: 20,
        x: 300,
        y: 400,
        toJSON: () => ({}),
      }) as DOMRect

    await broken.trigger('click')

    expect(navigateRule).not.toHaveBeenCalled()
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
    expect(interactionStore.popupState.x).toBe(42)
    expect(interactionStore.popupState.y).toBe(84)
    popup.unmount()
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
