import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const { mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: mockToastSuccess, error: mockToastError },
}))

import SequenceOfPlay from '@/components/game-data/SequenceOfPlay.vue'
import type {
  SopDocument,
  SopNestedListMode,
  SopPreferenceState,
  SopViewerState,
} from '@/types/sop'

const content: SopDocument = {
  title: 'Portable Sequence of Play',
  presentation: { nestedLists: 'inline' },
  topics: {
    groups: [
      {
        slug: 'terrain',
        label: 'Terrain',
        ref: 'B',
        topics: [
          { slug: 'bridge', label: 'Bridge', ref: 'B.6' },
          { slug: 'woods', label: 'Woods', ref: 'B.7' },
        ],
      },
      { slug: 'snipers', label: 'Snipers', ref: 'A.15', topics: [] },
      { slug: 'entry', label: 'Entry', ref: 'A.2', topics: [] },
      { slug: 'night', label: 'Night', ref: 'E.1', topics: [] },
      { slug: 'dd-tanks', label: 'DD Tanks', ref: 'D.16', topics: [] },
      { slug: 'japanese', label: 'Japanese', ref: 'G.1', topics: [] },
      { slug: 'seaborne-assault', label: 'Seaborne Assault', ref: 'G.14', topics: [] },
      { slug: 'design-your-own', label: 'Design your own', ref: 'H', topics: [] },
    ],
  },
  intro: [
    { nodes: [{ text: 'Intro sentence one.' }] },
    { nodes: [{ text: 'Intro sniper note.', tags: 'snipers' }] },
  ],
  pre_game: {
    label: 'Pre-game Sequence',
    description: [{ nodes: [{ text: 'Pre-game description.' }] }],
    items: [
      { indent: 0, lines: [{ nodes: [{ text: 'Base setup.' }] }] },
      {
        indent: 1,
        lines: [{ nodes: [{ text: 'Design your own setup.', tags: 'design-your-own' }] }],
      },
      { indent: 1, lines: [{ nodes: [{ text: 'Night setup.', tags: 'night' }] }] },
    ],
  },
  phases: [
    {
      slug: 'rally',
      label: 'RALLY PHASE',
      marker: { text: '†', tags: 'snipers' },
      description: [{ nodes: [{ text: 'Rally phase note.' }] }],
      parts: [
        {
          slug: 'start',
          label: 'START of RPh',
          steps: [
            {
              ref: '1.11',
              actor: 'A',
              lines: [
                {
                  nodes: [
                    { text: 'Roll for reinforcements' },
                    {
                      tags: 'entry',
                      nodes: [{ text: ' (' }, { text: 'DD tanks' }, { text: ').' }],
                    },
                  ],
                },
                { nodes: [{ text: 'Remove PF markers {{L:A.2.5}}.' }] },
                {
                  nodes: [
                    { text: 'Landing craft ' },
                    {
                      term: 'LC, ',
                      refs: [
                        { ref: 'G.1.6.6.4', tags: 'japanese' },
                        { ref: 'G.14.2.3', tags: 'seaborne-assault' },
                      ],
                    },
                    { text: ' arrive.' },
                  ],
                },
                {
                  nodes: [
                    { text: 'Advance' },
                    { tags: 'woods', nodes: [{ text: ', through woods' }] },
                    { text: '.' },
                  ],
                },
              ],
            },
            {
              ref: '1.12',
              actor: 'D',
              lines: [
                {
                  nodes: [
                    { text: 'Set up' },
                    {
                      prefix: ' (',
                      suffix: ')',
                      list: [
                        { nodes: [{ text: 'DD tanks', tags: 'dd-tanks' }] },
                        { nodes: [{ text: 'Cloaking', tags: 'night' }] },
                      ],
                    },
                    { text: '.' },
                  ],
                },
              ],
            },
            {
              ref: '1.13',
              actor: null,
              lines: [{ nodes: [{ tags: 'night', nodes: [{ text: 'Night-only note.' }] }] }],
            },
          ],
        },
        {
          slug: 'empty-start',
          label: 'SPECIAL START',
          steps: [
            {
              ref: '9.1',
              actor: 'B',
              lines: [
                { nodes: [{ text: 'Unknown tag line.', tags: 'unknown-tag' }] },
                { nodes: [{ text: 'TODO line.', tags: 'TODO' }] },
              ],
            },
          ],
        },
        {
          slug: 'night-part',
          label: 'NIGHT PART',
          steps: [
            {
              ref: '9.2',
              lines: [{ nodes: [{ text: 'Night part line.', tags: 'night' }] }],
            },
          ],
        },
      ],
    },
    {
      slug: 'empty-phase',
      label: 'EMPTY PHASE',
      parts: [
        {
          slug: 'empty-part',
          label: 'EMPTY PART',
          steps: [
            {
              ref: '9.9',
              lines: [{ nodes: [{ text: 'Night-only phase line.', tags: 'night' }] }],
            },
          ],
        },
      ],
    },
  ],
}

const minimal: SopDocument = {
  title: 'Minimal Sequence of Play',
  intro: [{ nodes: [{ text: 'Minimal intro.' }] }],
  phases: [
    {
      slug: 'one',
      label: 'ONE PHASE',
      parts: [
        {
          slug: 'part',
          label: 'PART',
          steps: [{ ref: '1', lines: [{ nodes: [{ text: 'Minimal step.' }] }] }],
        },
      ],
    },
  ],
}

const nightOnly: SopDocument = {
  title: 'Night only',
  topics: { groups: [{ slug: 'night', label: 'Night', ref: 'E', topics: [] }] },
  phases: [
    {
      slug: 'night-phase',
      label: 'NIGHT PHASE',
      parts: [
        {
          slug: 'part',
          label: 'PART',
          steps: [{ ref: '1', lines: [{ nodes: [{ text: 'Night only.', tags: 'night' }] }] }],
        },
      ],
    },
  ],
}

function preferences(
  hiddenTopics: string[] = [],
  nestedLists: SopNestedListMode | null = null,
): SopPreferenceState {
  return { hiddenTopics, nestedLists }
}

function mountSop(
  options: {
    content?: SopDocument
    moduleId?: string | null
    preferences?: SopPreferenceState | null
    viewerState?: SopViewerState | null
    savePreferences?: ((state: SopPreferenceState) => boolean | Promise<boolean>) | null
  } = {},
) {
  const pinia = createPinia()
  setActivePinia(pinia)

  return mount(SequenceOfPlay, {
    props: {
      content: options.content ?? content,
      moduleId: options.moduleId === undefined ? 'module-core' : options.moduleId,
      preferences: options.preferences ?? preferences(),
      viewerState: options.viewerState ?? null,
      savePreferences: options.savePreferences ?? null,
    },
    global: { plugins: [pinia] },
  })
}

async function openSettings(wrapper: ReturnType<typeof mountSop>) {
  await wrapper.find('[data-sop-settings-trigger]').trigger('click')
  return wrapper.find('[data-sop-settings]')
}

function section(wrapper: ReturnType<typeof mountSop>, key: string) {
  return wrapper.find(`[data-sop-section="${key}"]`)
}

async function expandPhase(
  wrapper: ReturnType<typeof mountSop>,
  slug = 'rally',
): Promise<void> {
  await section(wrapper, `phase:${slug}`).trigger('click')
}

function paragraphs(wrapper: ReturnType<typeof mountSop>): string[] {
  return wrapper.findAll('p').map((paragraph) => paragraph.text().trim())
}

function paragraph(wrapper: ReturnType<typeof mountSop>, text: string) {
  return wrapper.findAll('p').find((item) => item.text().includes(text))
}

describe('SequenceOfPlay', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('renders the introduction and one original sentence per block line', async () => {
    const wrapper = mountSop()
    await expandPhase(wrapper)

    expect(wrapper.find('[data-sop-intro]').text()).toContain('Intro sentence one.')
    expect(paragraphs(wrapper)).toContain('Roll for reinforcements (DD tanks).')
    expect(paragraphs(wrapper)).toContain('Remove PF markers A.2.5.')
    expect(paragraph(wrapper, 'Roll for reinforcements')).not.toBe(
      paragraph(wrapper, 'Remove PF markers'),
    )
  })

  it('removes a hidden tagged span and the punctuation it owns', async () => {
    const wrapper = mountSop({ preferences: preferences(['entry', 'woods']) })
    await expandPhase(wrapper)

    expect(paragraph(wrapper, 'Roll for reinforcements')!.text().trim()).toBe(
      'Roll for reinforcements',
    )
    expect(paragraph(wrapper, 'Advance')!.text().trim()).toBe('Advance.')
    expect(paragraph(wrapper, 'Roll for reinforcements')!.text()).not.toContain('DD tanks')
    expect(paragraph(wrapper, 'Advance')!.text()).not.toContain('through woods')
  })

  it('keeps a visible tagged space and removes it with its topic', async () => {
    const spaced: SopDocument = {
      title: 'Spacing',
      topics: { groups: [{ slug: 'entry', label: 'Entry', ref: 'A', topics: [] }] },
      phases: [
        {
          slug: 'p',
          label: 'PHASE',
          parts: [
            {
              slug: 'part',
              label: 'PART',
              steps: [
                {
                  ref: '1',
                  lines: [
                    {
                      nodes: [
                        { text: 'Alpha' },
                        { text: ' ', tags: 'entry' },
                        { text: 'Beta', tags: 'entry' },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    }

    const visible = mountSop({ content: spaced })
    await visible.find('[data-sop-section="phase:p"]').trigger('click')
    expect(paragraph(visible, 'Alpha')!.text()).toBe('Alpha Beta')

    const hiddenSpace = mountSop({
      content: spaced,
      preferences: preferences(['entry']),
    })
    await hiddenSpace.find('[data-sop-section="phase:p"]').trigger('click')
    expect(paragraph(hiddenSpace, 'Alpha')!.text()).toBe('Alpha')
  })

  it('removes a line, step, part, and phase when nothing visible remains', async () => {
    const wrapper = mountSop({ preferences: preferences(['night']) })
    await expandPhase(wrapper)

    expect(paragraph(wrapper, 'Night-only note.')).toBeUndefined()
    expect(wrapper.text()).not.toContain('1.13')
    expect(wrapper.text()).not.toContain('NIGHT PART')
    expect(wrapper.text()).not.toContain('EMPTY PHASE')
    expect(wrapper.text()).not.toContain('Night part line.')
    expect(wrapper.text()).not.toContain('Night-only phase line.')
  })

  it('keeps a shared term with only its visible references in order', async () => {
    const wrapper = mountSop({ preferences: preferences(['seaborne-assault']) })
    await expandPhase(wrapper)

    const line = paragraph(wrapper, 'Landing craft')!
    expect(line.text()).toContain('LC,')
    expect(line.text()).toContain('G.1.6.6.4')
    expect(line.text()).not.toContain('G.14.2.3')
    expect(line.findAll('a[data-rule-number="G.1.6.6.4"]')).toHaveLength(1)
    expect(line.findAll('a[data-rule-number="G.14.2.3"]')).toHaveLength(0)
  })

  it('removes a shared term when all of its references are hidden', async () => {
    const wrapper = mountSop({ preferences: preferences(['japanese', 'seaborne-assault']) })
    await expandPhase(wrapper)

    const line = paragraph(wrapper, 'Landing craft')!
    expect(line.text()).not.toContain('LC,')
    expect(line.findAll('a[data-rule-number]')).toHaveLength(0)
  })

  it('renders inline nested lists with their prefix, separator, and suffix', async () => {
    const wrapper = mountSop()
    await expandPhase(wrapper)

    const line = paragraph(wrapper, 'Set up')!
    expect(line.text().trim()).toBe('Set up (DD tanks, Cloaking).')
    expect(line.find('[data-sop-nested-list="inline"]').exists()).toBe(true)
  })

  it('removes an inline nested list entirely when all of its items are hidden', async () => {
    const wrapper = mountSop({ preferences: preferences(['dd-tanks', 'night']) })
    await expandPhase(wrapper)

    const line = paragraph(wrapper, 'Set up')!
    expect(line.text().trim()).toBe('Set up.')
    expect(line.find('[data-sop-nested-list]').exists()).toBe(false)
  })

  it('renders a popup nested list trigger that opens on click with visible items only', async () => {
    const wrapper = mountSop({ preferences: preferences(['night'], 'popup') })
    await expandPhase(wrapper)

    const line = paragraph(wrapper, 'Set up')!
    const trigger = line.find('[data-sop-list-trigger]')
    expect(trigger.exists()).toBe(true)
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(line.find('[data-sop-list-panel]').exists()).toBe(false)

    await trigger.trigger('click')

    expect(trigger.attributes('aria-expanded')).toBe('true')
    const panel = line.find('[data-sop-list-panel]')
    expect(panel.exists()).toBe(true)
    expect(panel.text()).toContain('DD tanks')
    expect(panel.text()).not.toContain('Cloaking')
    expect(line.text()).not.toContain('(')
  })

  it('opens a popup nested list on hover', async () => {
    const wrapper = mountSop({ preferences: preferences([], 'popup') })
    await expandPhase(wrapper)

    const line = paragraph(wrapper, 'Set up')!
    const trigger = line.find('[data-sop-list-trigger]')
    await trigger.trigger('mouseenter')

    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(line.find('[data-sop-list-panel]').text()).toContain('Cloaking')
  })

  it('renders no popup trigger when every nested-list item is hidden', async () => {
    const wrapper = mountSop({ preferences: preferences(['dd-tanks', 'night'], 'popup') })
    await expandPhase(wrapper)

    expect(paragraph(wrapper, 'Set up')!.find('[data-sop-list-trigger]').exists()).toBe(false)
  })

  it('renders rule links with the owning Module context', async () => {
    const wrapper = mountSop({ moduleId: 'module-core' })
    await expandPhase(wrapper)

    const link = wrapper.find('a[data-rule-number="A.2.5"]')
    expect(link.exists()).toBe(true)
    expect(link.element.closest('[data-rule-context]')?.getAttribute('data-rule-context')).toBe(
      'module-core',
    )
  })

  it('renders actor badges and phase markers and hides a conditional marker', async () => {
    const wrapper = mountSop()
    await expandPhase(wrapper)

    expect(wrapper.find('[data-sop-actor="A"]').exists()).toBe(true)
    expect(wrapper.find('[data-sop-actor="D"]').exists()).toBe(true)
    expect(section(wrapper, 'phase:rally').text()).toContain('†')
    expect(wrapper.find('[data-sop-marker]').text()).toBe('†')

    const hidden = mountSop({ preferences: preferences(['snipers']) })
    await expandPhase(hidden)

    expect(section(hidden, 'phase:rally').text()).not.toContain('†')
    expect(hidden.find('[data-sop-marker]').exists()).toBe(false)
    expect(hidden.text()).not.toContain('Intro sniper note.')
  })

  it('starts the pre-game section and phases collapsed and expands them on click', async () => {
    const wrapper = mountSop()

    expect(section(wrapper, 'pre-game').attributes('aria-expanded')).toBe('false')
    expect(wrapper.text()).not.toContain('Pre-game description.')
    expect(section(wrapper, 'phase:rally').attributes('aria-expanded')).toBe('false')
    expect(wrapper.text()).not.toContain('START of RPh')

    await section(wrapper, 'pre-game').trigger('click')
    expect(section(wrapper, 'pre-game').attributes('aria-expanded')).toBe('true')
    expect(wrapper.text()).toContain('Pre-game description.')

    const indented = wrapper
      .findAll('[data-sop-pregame-item]')
      .find((item) => item.text().includes('Design your own setup.'))
    expect(indented?.attributes('style')).toContain('1rem')

    await section(wrapper, 'phase:rally').trigger('click')
    expect(section(wrapper, 'phase:rally').attributes('aria-expanded')).toBe('true')
    expect(wrapper.text()).toContain('Rally phase note.')
    expect(wrapper.text()).toContain('START of RPh')
  })

  it('finds a phase description in search and expands the phase', async () => {
    const wrapper = mountSop()
    await wrapper.find('[data-sop-search]').setValue('Rally phase note')

    expect(section(wrapper, 'phase:rally').attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[data-sop-phase-description]').text()).toContain('Rally phase note.')
    expect(paragraph(wrapper, 'Roll for reinforcements')).toBeUndefined()
  })

  it('auto-expands matching phases during search and filters out other lines', async () => {
    const wrapper = mountSop()
    await wrapper.find('[data-sop-search]').setValue('PF markers')

    expect(section(wrapper, 'phase:rally').attributes('aria-expanded')).toBe('true')
    expect(paragraph(wrapper, 'Remove PF markers')).toBeTruthy()
    expect(paragraph(wrapper, 'Roll for reinforcements')).toBeUndefined()
    expect(section(wrapper, 'phase:empty-phase').exists()).toBe(false)
  })

  it('auto-expands matching pre-game content during search', async () => {
    const wrapper = mountSop()
    await wrapper.find('[data-sop-search]').setValue('Base setup')

    expect(section(wrapper, 'pre-game').attributes('aria-expanded')).toBe('true')
    expect(paragraph(wrapper, 'Base setup.')).toBeTruthy()
    expect(section(wrapper, 'phase:rally').exists()).toBe(false)
  })

  it('uses the content nested-list default when no preference overrides it', async () => {
    const popupDefault: SopDocument = {
      ...content,
      presentation: { nestedLists: 'popup' },
    }
    const wrapper = mountSop({ content: popupDefault, preferences: null })
    await expandPhase(wrapper)

    expect(paragraph(wrapper, 'Set up')!.find('[data-sop-list-trigger]').exists()).toBe(true)
  })

  it('restores manual collapse state when the search query is cleared', async () => {
    const wrapper = mountSop()
    await expandPhase(wrapper)
    expect(paragraph(wrapper, 'Roll for reinforcements')).toBeTruthy()

    await wrapper.find('[data-sop-search]').setValue('PF markers')
    expect(paragraph(wrapper, 'Roll for reinforcements')).toBeUndefined()

    await wrapper.find('[data-sop-search]').setValue('')
    expect(paragraph(wrapper, 'Roll for reinforcements')).toBeTruthy()
    expect(section(wrapper, 'phase:rally').attributes('aria-expanded')).toBe('true')
  })

  it('reads and writes a supplied session viewer state', async () => {
    const viewerState: SopViewerState = {
      searchQuery: '',
      expandedSections: new Set(['phase:rally']),
      expandedGroups: new Set(),
    }
    const wrapper = mountSop({ viewerState })

    expect(section(wrapper, 'phase:rally').attributes('aria-expanded')).toBe('true')
    expect(paragraph(wrapper, 'Roll for reinforcements')).toBeTruthy()

    await wrapper.find('[data-sop-search]').setValue('PF markers')
    expect(viewerState.searchQuery).toBe('PF markers')

    await wrapper.find('[data-sop-search]').setValue('')
    await section(wrapper, 'phase:rally').trigger('click')
    expect(viewerState.expandedSections.has('phase:rally')).toBe(false)
  })

  it('search ignores hidden-topic text and finds nested-list item text', async () => {
    const hidden = mountSop({ preferences: preferences(['night']) })
    await hidden.find('[data-sop-search]').setValue('Cloaking')

    expect(hidden.find('[data-sop-empty]').exists()).toBe(true)
    expect(hidden.find('[data-sop-empty]').text()).toContain('No sequence of play data available.')

    const popup = mountSop({ preferences: preferences([], 'popup') })
    await popup.find('[data-sop-search]').setValue('Cloaking')

    expect(section(popup, 'phase:rally').exists()).toBe(true)
    const trigger = paragraph(popup, 'Set up')!.find('[data-sop-list-trigger]')
    expect(trigger.exists()).toBe(true)
    await trigger.trigger('click')
    expect(paragraph(popup, 'Set up')!.find('[data-sop-list-panel]').text()).toContain('Cloaking')
  })

  it('keeps unknown tags and the TODO review marker visible', async () => {
    const wrapper = mountSop({
      preferences: preferences([
        'terrain',
        'bridge',
        'woods',
        'snipers',
        'entry',
        'night',
        'dd-tanks',
        'japanese',
        'seaborne-assault',
        'design-your-own',
      ]),
    })
    await expandPhase(wrapper)

    expect(paragraph(wrapper, 'Unknown tag line.')).toBeTruthy()
    expect(paragraph(wrapper, 'TODO line.')).toBeTruthy()
  })

  it('renders content without topics and without nested lists', async () => {
    const wrapper = mountSop({ content: minimal, preferences: preferences(['night']) })
    await wrapper.find('[data-sop-section="phase:one"]').trigger('click')

    expect(wrapper.text()).toContain('Minimal intro.')
    expect(wrapper.text()).toContain('Minimal step.')
    expect(wrapper.find('[data-sop-nested-list]').exists()).toBe(false)
    expect(wrapper.find('[data-sop-empty]').exists()).toBe(false)
    expect(wrapper.find('[data-sop-settings-trigger]').exists()).toBe(false)
    expect(wrapper.find('[data-sop-settings]').exists()).toBe(false)
  })

  it('renders a muted message when nothing is visible', () => {
    const wrapper = mountSop({ content: nightOnly, preferences: preferences(['night']) })

    const empty = wrapper.find('[data-sop-empty]')
    expect(empty.exists()).toBe(true)
    expect(empty.text()).toBe('No sequence of play data available.')
  })
})

describe('SequenceOfPlay — topic and settings popover', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockToastSuccess.mockReset()
    mockToastError.mockReset()
  })

  const noTopicsWithNestedList: SopDocument = {
    title: 'No topics with nested list',
    phases: [
      {
        slug: 'phase',
        label: 'PHASE',
        parts: [
          {
            slug: 'part',
            label: 'PART',
            steps: [
              {
                ref: '1',
                lines: [
                  {
                    nodes: [
                      { text: 'Nested' },
                      {
                        prefix: ' (',
                        suffix: ')',
                        list: [{ nodes: [{ text: 'Only item' }] }],
                      },
                      { text: '.' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  }

  it('offers a visible/hidden checkbox per leaf topic and filters content when hidden', async () => {
    const wrapper = mountSop()
    const popover = await openSettings(wrapper)

    expect(popover.find('[data-sop-topics]').exists()).toBe(true)
    expect(popover.text().toLowerCase()).not.toContain('bold')
    const night = popover.find('[data-sop-topic-checkbox="night"]')
    expect(night.exists()).toBe(true)
    expect((night.element as HTMLInputElement).checked).toBe(true)

    await night.setValue(false)
    expect((night.element as HTMLInputElement).checked).toBe(false)

    await expandPhase(wrapper)
    expect(paragraph(wrapper, 'Night-only note.')).toBeUndefined()
    expect(wrapper.text()).not.toContain('NIGHT PART')
    expect(wrapper.text()).not.toContain('EMPTY PHASE')

    await night.setValue(true)
    expect((night.element as HTMLInputElement).checked).toBe(true)
    expect(paragraph(wrapper, 'Night-only note.')).toBeTruthy()
  })

  it('toggles all child topics from a group checkbox and shows an indeterminate partial state', async () => {
    const wrapper = mountSop()
    const popover = await openSettings(wrapper)

    expect(wrapper.find('[data-sop-group-topics="terrain"]').exists()).toBe(false)
    await popover.find('[data-sop-group-expand="terrain"]').trigger('click')
    expect(wrapper.find('[data-sop-group-topics="terrain"]').exists()).toBe(true)

    const groupCheckbox = () =>
      wrapper.find('[data-sop-group-checkbox="terrain"]')
    const bridgeCheckbox = () => wrapper.find('[data-sop-topic-checkbox="bridge"]')
    const woodsCheckbox = () => wrapper.find('[data-sop-topic-checkbox="woods"]')

    expect((groupCheckbox().element as HTMLInputElement).checked).toBe(true)
    expect((groupCheckbox().element as HTMLInputElement).indeterminate).toBe(false)

    await bridgeCheckbox().setValue(false)
    expect((groupCheckbox().element as HTMLInputElement).indeterminate).toBe(true)
    expect((groupCheckbox().element as HTMLInputElement).checked).toBe(false)
    expect((woodsCheckbox().element as HTMLInputElement).checked).toBe(true)

    await groupCheckbox().setValue(true)
    expect((groupCheckbox().element as HTMLInputElement).indeterminate).toBe(false)
    expect((groupCheckbox().element as HTMLInputElement).checked).toBe(true)
    expect((bridgeCheckbox().element as HTMLInputElement).checked).toBe(true)
    expect((woodsCheckbox().element as HTMLInputElement).checked).toBe(true)

    await groupCheckbox().setValue(false)
    expect((groupCheckbox().element as HTMLInputElement).indeterminate).toBe(false)
    expect((groupCheckbox().element as HTMLInputElement).checked).toBe(false)
    expect((bridgeCheckbox().element as HTMLInputElement).checked).toBe(false)
    expect((woodsCheckbox().element as HTMLInputElement).checked).toBe(false)
  })

  it('makes a group without subtopics a directly checkable leaf topic', async () => {
    const wrapper = mountSop()
    const popover = await openSettings(wrapper)

    expect(wrapper.find('[data-sop-group-expand="design-your-own"]').exists()).toBe(false)
    const leaf = popover.find('[data-sop-topic-checkbox="design-your-own"]')
    expect(leaf.exists()).toBe(true)
    expect((leaf.element as HTMLInputElement).checked).toBe(true)

    await leaf.setValue(false)
    await section(wrapper, 'pre-game').trigger('click')

    expect(wrapper.text()).toContain('Base setup.')
    expect(wrapper.text()).not.toContain('Design your own setup.')
  })

  it('filters fragments, shared-term refs, nested-list items, and empty containers from the popover', async () => {
    const wrapper = mountSop()
    const popover = await openSettings(wrapper)

    await popover.find('[data-sop-topic-checkbox="entry"]').setValue(false)
    await popover.find('[data-sop-topic-checkbox="japanese"]').setValue(false)
    await popover.find('[data-sop-topic-checkbox="seaborne-assault"]').setValue(false)
    await popover.find('[data-sop-topic-checkbox="dd-tanks"]').setValue(false)
    await expandPhase(wrapper)

    expect(paragraph(wrapper, 'Roll for reinforcements')!.text().trim()).toBe(
      'Roll for reinforcements',
    )
    const landing = paragraph(wrapper, 'Landing craft')!
    expect(landing.text()).not.toContain('LC,')
    expect(landing.findAll('a[data-rule-number]')).toHaveLength(0)
    expect(paragraph(wrapper, 'Set up')!.text().trim()).toBe('Set up (Cloaking).')
    expect(paragraph(wrapper, 'Set up')!.text()).not.toContain('DD tanks')
    expect(paragraph(wrapper, 'Set up')!.find('[data-sop-nested-list]').exists()).toBe(true)

    await popover.find('[data-sop-topic-checkbox="night"]').setValue(false)
    expect(paragraph(wrapper, 'Set up')!.text().trim()).toBe('Set up.')
    expect(paragraph(wrapper, 'Set up')!.find('[data-sop-nested-list]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Night-only note.')
    expect(wrapper.text()).not.toContain('NIGHT PART')
    expect(wrapper.text()).not.toContain('EMPTY PHASE')
  })

  it('initializes editable state from supplied preferences and resyncs when they change', async () => {
    const wrapper = mountSop({ preferences: preferences(['night'], 'popup') })
    const popover = await openSettings(wrapper)

    expect(
      (popover.find('[data-sop-topic-checkbox="night"]').element as HTMLInputElement).checked,
    ).toBe(false)
    expect(popover.find('[data-sop-nested-mode="popup"]').attributes('aria-pressed')).toBe('true')
    await expandPhase(wrapper)
    expect(paragraph(wrapper, 'Set up')!.find('[data-sop-list-trigger]').exists()).toBe(true)

    await wrapper.setProps({ preferences: preferences(['entry'], 'inline') })

    expect(
      (wrapper.find('[data-sop-topic-checkbox="night"]').element as HTMLInputElement).checked,
    ).toBe(true)
    expect(
      (wrapper.find('[data-sop-topic-checkbox="entry"]').element as HTMLInputElement).checked,
    ).toBe(false)
    expect(wrapper.find('[data-sop-nested-mode="inline"]').attributes('aria-pressed')).toBe('true')
    expect(paragraph(wrapper, 'Set up')!.find('[data-sop-nested-list="inline"]').exists()).toBe(
      true,
    )
  })

  it('updates effective nested-list rendering immediately from the Inline/Popup control', async () => {
    const wrapper = mountSop()
    await expandPhase(wrapper)
    const popover = await openSettings(wrapper)

    expect(paragraph(wrapper, 'Set up')!.find('[data-sop-nested-list="inline"]').exists()).toBe(
      true,
    )

    await popover.find('[data-sop-nested-mode="popup"]').trigger('click')

    expect(paragraph(wrapper, 'Set up')!.find('[data-sop-nested-list="inline"]').exists()).toBe(
      false,
    )
    expect(paragraph(wrapper, 'Set up')!.find('[data-sop-list-trigger]').exists()).toBe(true)
    expect(popover.find('[data-sop-nested-mode="popup"]').attributes('aria-pressed')).toBe('true')

    await popover.find('[data-sop-nested-mode="inline"]').trigger('click')
    expect(paragraph(wrapper, 'Set up')!.find('[data-sop-nested-list="inline"]').exists()).toBe(
      true,
    )
  })

  it('resolves nested-list mode as member override, then content default, then inline', async () => {
    const popupDefault: SopDocument = {
      ...content,
      presentation: { nestedLists: 'popup' },
    }

    const defaulted = mountSop({ content: popupDefault, preferences: null })
    await expandPhase(defaulted)
    expect(paragraph(defaulted, 'Set up')!.find('[data-sop-list-trigger]').exists()).toBe(true)

    const overridden = mountSop({
      content: popupDefault,
      preferences: preferences([], 'inline'),
    })
    await expandPhase(overridden)
    expect(paragraph(overridden, 'Set up')!.find('[data-sop-nested-list="inline"]').exists()).toBe(
      true,
    )
    expect(paragraph(overridden, 'Set up')!.find('[data-sop-list-trigger]').exists()).toBe(false)

    const noDefault: SopDocument = { ...content, presentation: undefined }
    const inlineFallback = mountSop({ content: noDefault, preferences: null })
    await expandPhase(inlineFallback)
    expect(
      paragraph(inlineFallback, 'Set up')!.find('[data-sop-nested-list="inline"]').exists(),
    ).toBe(true)
  })

  it('saves the exact serializable state through the adapter and reports success', async () => {
    const savePreferences = vi.fn().mockResolvedValue(true)
    const wrapper = mountSop({
      preferences: preferences(['night'], 'popup'),
      savePreferences,
    })
    const popover = await openSettings(wrapper)

    await popover.find('[data-sop-topic-checkbox="entry"]').setValue(false)
    await popover.find('[data-sop-nested-mode="inline"]').trigger('click')
    await popover.find('[data-sop-save]').trigger('click')
    await flushPromises()

    expect(savePreferences).toHaveBeenCalledTimes(1)
    const payload = savePreferences.mock.calls[0]![0] as SopPreferenceState
    expect(payload).toEqual({ hiddenTopics: ['night', 'entry'], nestedLists: 'inline' })
    expect(JSON.parse(JSON.stringify(payload))).toEqual(payload)
    expect(mockToastSuccess).toHaveBeenCalledTimes(1)
    expect(mockToastError).not.toHaveBeenCalled()
  })

  it('reports a failure when the save adapter resolves false', async () => {
    const savePreferences = vi.fn().mockResolvedValue(false)
    const wrapper = mountSop({ savePreferences })
    const popover = await openSettings(wrapper)

    await popover.find('[data-sop-save]').trigger('click')
    await flushPromises()

    expect(savePreferences).toHaveBeenCalledTimes(1)
    expect(mockToastSuccess).not.toHaveBeenCalled()
    expect(mockToastError).toHaveBeenCalledTimes(1)
  })

  it('resets hidden topics locally without calling the adapter or resetting the nested-list override', async () => {
    const savePreferences = vi.fn().mockResolvedValue(true)
    const wrapper = mountSop({
      preferences: preferences(['night'], 'popup'),
      savePreferences,
    })
    const popover = await openSettings(wrapper)

    await popover.find('[data-sop-topic-checkbox="entry"]').setValue(false)
    await popover.find('[data-sop-reset]').trigger('click')

    expect(savePreferences).not.toHaveBeenCalled()
    expect(
      (popover.find('[data-sop-topic-checkbox="night"]').element as HTMLInputElement).checked,
    ).toBe(true)
    expect(
      (popover.find('[data-sop-topic-checkbox="entry"]').element as HTMLInputElement).checked,
    ).toBe(true)
    expect(popover.find('[data-sop-nested-mode="popup"]').attributes('aria-pressed')).toBe('true')

    await expandPhase(wrapper)
    expect(paragraph(wrapper, 'Night-only note.')).toBeTruthy()
  })

  it('renders no topic filter when content has no topics, but keeps nested-list settings reachable', async () => {
    const wrapper = mountSop({ content: noTopicsWithNestedList })
    const popover = await openSettings(wrapper)

    expect(popover.find('[data-sop-topics]').exists()).toBe(false)
    expect(popover.find('[data-sop-nested-lists]').exists()).toBe(true)
    expect(popover.find('[data-sop-nested-mode="inline"]').exists()).toBe(true)
    expect(popover.find('[data-sop-nested-mode="popup"]').exists()).toBe(true)
  })

  it('retains expanded topic groups in supplied session viewer state and falls back locally', async () => {
    const viewerState: SopViewerState = {
      searchQuery: '',
      expandedSections: new Set(),
      expandedGroups: new Set(),
    }
    const wrapper = mountSop({ viewerState })
    const popover = await openSettings(wrapper)

    expect(wrapper.find('[data-sop-group-topics="terrain"]').exists()).toBe(false)
    await popover.find('[data-sop-group-expand="terrain"]').trigger('click')
    expect(viewerState.expandedGroups.has('terrain')).toBe(true)
    expect(wrapper.find('[data-sop-group-topics="terrain"]').exists()).toBe(true)

    await wrapper.find('[data-sop-group-expand="terrain"]').trigger('click')
    expect(viewerState.expandedGroups.has('terrain')).toBe(false)
    expect(wrapper.find('[data-sop-group-topics="terrain"]').exists()).toBe(false)

    const local = mountSop()
    const localPopover = await openSettings(local)
    await localPopover.find('[data-sop-group-expand="terrain"]').trigger('click')
    expect(local.find('[data-sop-group-topics="terrain"]').exists()).toBe(true)
  })

  it('does not import or write the membership store from the viewer', () => {
    for (const file of ['SequenceOfPlay.vue', 'SopSettingsPopover.vue']) {
      const source = readFileSync(
        resolve(process.cwd(), 'src/components/game-data', file),
        'utf8',
      )
      expect(source).not.toContain('useMembershipStore')
      expect(source).not.toContain('membershipStore')
      expect(source).not.toContain('updateMembership')
      expect(source).not.toContain(['bold', 'tags'].join('_'))
      expect(source).not.toContain(['bold', 'Tags'].join(''))
      expect(source).not.toMatch(new RegExp([ 'bold', 'topic' ].join('[- ]'), 'i'))
    }
  })
})
