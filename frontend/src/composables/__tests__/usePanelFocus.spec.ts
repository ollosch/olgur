import { describe, it, expect, afterEach } from 'vitest'
import { defineComponent, h, nextTick, ref, type Ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { usePanelFocus, type UsePanelFocusReturn } from '@/composables/usePanelFocus'

interface EntrySpec {
  id: string
  disabled?: boolean
  ariaDisabled?: boolean
}

interface HarnessOptions {
  active?: Ref<boolean>
  entries?: EntrySpec[]
  entrySelector?: string
  focusSelector?: string
  includeFocusTarget?: boolean
}

function mountHarness(options: HarnessOptions = {}) {
  const container = ref<HTMLElement | null>(null)
  let focus!: UsePanelFocusReturn

  const Harness = defineComponent({
    setup() {
      focus = usePanelFocus({
        container,
        active: options.active,
        entrySelector: options.entrySelector,
        focusSelector: options.focusSelector,
      })
      return () =>
        h(
          'div',
          {
            ref: container,
            onKeydown: (event: KeyboardEvent) => focus.onKeyDown(event),
          },
          [
            options.includeFocusTarget
              ? h('input', { 'data-test': 'search', 'data-id': 'search' })
              : null,
            ...(options.entries ?? [{ id: 'a' }, { id: 'b' }]).map((entry) =>
              h(
                'button',
                {
                  'data-panel-entry': '',
                  'data-id': entry.id,
                  disabled: entry.disabled ?? false,
                  'aria-disabled': entry.ariaDisabled ? 'true' : undefined,
                },
                entry.id,
              ),
            ),
          ],
        )
    },
  })

  const wrapper = mount(Harness, { attachTo: document.body })
  const entries = Array.from(wrapper.element.children).filter(
    (child): child is HTMLElement => child instanceof HTMLElement,
  )
  const bodyEntries = new Map(entries.map((el) => [el.dataset['id'] ?? '', el]))
  return { wrapper, focus, container, bodyEntries }
}

function keydown(target: Element, key: string): void {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
}

describe('usePanelFocus', () => {
  afterEach(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    document.body.replaceChildren()
  })

  it('focuses the first eligible entry on mount when already active', () => {
    const { bodyEntries } = mountHarness({
      active: ref(true),
      entries: [
        { id: 'disabled', disabled: true },
        { id: 'aria-disabled', ariaDisabled: true },
        { id: 'a' },
        { id: 'b' },
      ],
    })

    expect(document.activeElement).toBe(bodyEntries.get('a'))
  })

  it('focuses the first eligible entry when activated and refocuses on reopen', async () => {
    const active = ref(false)
    const { bodyEntries } = mountHarness({ active })

    expect(document.activeElement).not.toBe(bodyEntries.get('a'))

    active.value = true
    await flushPromises()
    await nextTick()
    expect(document.activeElement).toBe(bodyEntries.get('a'))

    bodyEntries.get('b')!.focus()
    active.value = false
    await nextTick()
    bodyEntries.get('b')!.blur()
    expect(document.activeElement).not.toBe(bodyEntries.get('a'))

    active.value = true
    await flushPromises()
    await nextTick()
    expect(document.activeElement).toBe(bodyEntries.get('a'))
  })

  it('wraps ArrowDown and ArrowUp navigation over eligible entries only', () => {
    const { bodyEntries } = mountHarness({
      active: ref(true),
      entries: [
        { id: 'disabled', disabled: true },
        { id: 'aria-disabled', ariaDisabled: true },
        { id: 'a' },
        { id: 'b' },
      ],
    })

    const a = bodyEntries.get('a')!
    const b = bodyEntries.get('b')!
    expect(document.activeElement).toBe(a)

    keydown(a, 'ArrowDown')
    expect(document.activeElement).toBe(b)
    keydown(b, 'ArrowDown')
    expect(document.activeElement).toBe(a)
    keydown(a, 'ArrowUp')
    expect(document.activeElement).toBe(b)
    keydown(b, 'ArrowUp')
    expect(document.activeElement).toBe(a)
  })

  it('focuses and refocuses a configured focus target instead of entries', async () => {
    const active = ref(true)
    const { bodyEntries } = mountHarness({
      active,
      entries: [],
      includeFocusTarget: true,
      focusSelector: '[data-test="search"]',
    })
    const search = bodyEntries.get('search')!

    expect(document.activeElement).toBe(search)

    search.blur()
    active.value = false
    await nextTick()
    active.value = true
    await flushPromises()
    await nextTick()

    expect(document.activeElement).toBe(search)
  })

  it('finds and focuses an eligible entry by predicate for direct focus requests', () => {
    const { focus, bodyEntries } = mountHarness({
      entries: [
        { id: 'disabled', disabled: true },
        { id: 'a' },
        { id: 'b' },
      ],
    })

    const target = focus.focusEntry((entry) => entry.dataset['id'] === 'b')
    expect(target).toBe(bodyEntries.get('b'))
    expect(document.activeElement).toBe(bodyEntries.get('b'))

    const skipped = focus.focusEntry((entry) => entry.dataset['id'] === 'disabled')
    expect(skipped).toBeNull()

    expect(focus.focusFirst()).toBe(bodyEntries.get('a'))
    expect(document.activeElement).toBe(bodyEntries.get('a'))
  })
})
