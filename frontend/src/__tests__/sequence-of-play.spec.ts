import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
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
    },
    global: { plugins: [pinia] },
  })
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
  })

  it('renders a muted message when nothing is visible', () => {
    const wrapper = mountSop({ content: nightOnly, preferences: preferences(['night']) })

    const empty = wrapper.find('[data-sop-empty]')
    expect(empty.exists()).toBe(true)
    expect(empty.text()).toBe('No sequence of play data available.')
  })
})
