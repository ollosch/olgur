import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

const mockGet = vi.fn()
const mockPost = vi.fn()
const mockPut = vi.fn()
const mockDel = vi.fn()
const mockPatch = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: mockPost,
    put: mockPut,
    del: mockDel,
    patch: mockPatch,
    loading: mockLoading,
  })),
}))

vi.mock('@/components/ui/input', () => ({
  Input: defineComponent({
    name: 'InputStub',
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template:
      '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" v-bind="$attrs" />',
  }),
}))

const { mockToastSuccess } = vi.hoisted(() => ({ mockToastSuccess: vi.fn() }))

vi.mock('vue-sonner', () => ({
  toast: { success: mockToastSuccess, error: vi.fn() },
}))

import ReleaseVersionDialog from '@/components/systems/ReleaseVersionDialog.vue'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'
import { useSystemStore } from '@/stores/system'
import { useShortcutStore } from '@/stores/shortcut'
import type { Module, ModuleDraftChange, ModulePermissions } from '@/types/domain'
import { dialogStubs } from './helpers/dialogStubs'

const noModulePermissions: ModulePermissions = {
  'module.update': false,
  'module.delete': false,
  'content.view_draft': true,
  'content.view_released': false,
  'content.edit': false,
  'content.proofread': false,
  'version.publish': false,
  'version.amend_latest': false,
  'subscription.manage': false,
}

function makeModule(overrides: Partial<ModulePermissions> = {}): Module {
  return {
    id: 'mod1',
    system_id: 'sys1',
    slug: 'mod1',
    name: 'Core',
    description: null,
    config: null,
    is_core: true,
    sort_order: 0,
    draft_revision: 4,
    permissions: { ...noModulePermissions, ...overrides },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function setModule(permissions: Partial<ModulePermissions> = { 'version.publish': true }): void {
  useSystemStore().modulesBySystem = { sys1: [makeModule(permissions)] }
}

function makeChange(overrides: Partial<ModuleDraftChange> = {}): ModuleDraftChange {
  return {
    id: 'change1',
    module_id: 'mod1',
    module_version_id: null,
    entity_type: 'rule',
    entity_id: 'rule1',
    change_type: 'update',
    classification: 'semantic',
    content_before: { title: 'Old title', content: 'Old content' },
    content_after: { title: 'New title', content: 'New content' },
    changed_by: 'user1',
    changed_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function mockReview(changes: ModuleDraftChange[] = [makeChange()], revision = 4): void {
  mockGet.mockResolvedValue({
    ok: true,
    data: {
      data: changes,
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 1,
        last_page: 1,
        per_page: 100,
        total: changes.length,
      },
      draft_revision: revision,
    },
  })
}

function mountDialog() {
  return mount(ReleaseVersionDialog, {
    props: { systemId: 'sys1', moduleId: 'mod1', moduleName: 'Core', open: true },
    global: { stubs: dialogStubs() },
  })
}

describe('ReleaseVersionDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mockGet.mockReset()
    mockPatch.mockReset()
    mockReview()
    setModule()
  })

  it('loads the pending draft review on open', async () => {
    mockReview([makeChange()], 9)
    mountDialog()
    await flushPromises()

    expect(mockGet).toHaveBeenCalledWith('/systems/sys1/modules/mod1/draft-changes?pending=1')
  })

  it('releases a version with release notes covering the semantic groups', async () => {
    const systemStore = useSystemStore()
    const createVersion = vi
      .spyOn(systemStore, 'createVersion')
      .mockResolvedValue({ ok: true, data: undefined })

    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.find('#ver-string').setValue('0.1')
    await wrapper.find('input[data-note-input="rule:rule1"]').setValue('Clarified the rule')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(createVersion).toHaveBeenCalledWith('sys1', 'mod1', {
      version_string: '0.1',
      notes: '',
      expected_draft_revision: 4,
      release_notes: [{ entity_type: 'rule', entity_id: 'rule1', note: 'Clarified the rule' }],
    })
    expect(wrapper.emitted('update:open')).toContainEqual([false])
    expect(mockToastSuccess).toHaveBeenCalled()
  })

  it('disables release and refuses to submit while a semantic note is missing', async () => {
    const systemStore = useSystemStore()
    const createVersion = vi
      .spyOn(systemStore, 'createVersion')
      .mockResolvedValue({ ok: true, data: undefined })

    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.find('#ver-string').setValue('0.1')

    const release = wrapper.findAll('button').find((b) => b.text().trim() === 'Release')
    expect(release!.attributes('disabled')).toBeDefined()

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(createVersion).not.toHaveBeenCalled()
  })

  it('does not load the review when version.publish is false', async () => {
    setModule({ 'version.publish': false })

    mountDialog()
    await flushPromises()

    expect(mockGet).not.toHaveBeenCalled()
  })

  it('disables release and refuses to submit when version.publish is false', async () => {
    const systemStore = useSystemStore()
    const createVersion = vi
      .spyOn(systemStore, 'createVersion')
      .mockResolvedValue({ ok: true, data: undefined })

    const wrapper = mountDialog()
    await flushPromises()
    setModule({ 'version.publish': false })
    await flushPromises()

    await wrapper.find('#ver-string').setValue('0.1')
    await wrapper.find('input[data-note-input="rule:rule1"]').setValue('Clarified the rule')

    const release = wrapper.findAll('button').find((b) => b.text().trim() === 'Release')
    expect(release!.attributes('disabled')).toBeDefined()

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(createVersion).not.toHaveBeenCalled()
  })

  it('allows typo-only drafts to submit without release notes', async () => {
    mockReview([makeChange({ classification: 'typo' })])
    const systemStore = useSystemStore()
    const createVersion = vi
      .spyOn(systemStore, 'createVersion')
      .mockResolvedValue({ ok: true, data: undefined })

    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.find('#ver-string').setValue('0.2')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(createVersion).toHaveBeenCalledWith('sys1', 'mod1', {
      version_string: '0.2',
      notes: '',
      expected_draft_revision: 4,
      release_notes: [],
    })
  })

  it('reclassifies a group when the semantic/typo toggle is clicked', async () => {
    mockPatch.mockResolvedValue({ ok: true, data: {} })
    const wrapper = mountDialog()
    await flushPromises()

    const typo = wrapper.findAll('button').find((b) => b.text().trim() === 'Typo')
    await typo!.trigger('click')
    await flushPromises()

    expect(mockPatch).toHaveBeenCalledWith('/systems/sys1/modules/mod1/draft-changes/change1', {
      classification: 'typo',
    })
  })

  it('shows a conflict message and reloads the review on 409', async () => {
    const systemStore = useSystemStore()
    vi.spyOn(systemStore, 'createVersion').mockRejectedValue({
      type: 'conflict',
      message: 'The draft has changed since it was reviewed. Reload and try again.',
    })

    const wrapper = mountDialog()
    await flushPromises()
    expect(mockGet).toHaveBeenCalledTimes(1)

    await wrapper.find('#ver-string').setValue('0.1')
    await wrapper.find('input[data-note-input="rule:rule1"]').setValue('Clarified')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain(
      'The draft has changed since it was reviewed. Reload and try again.',
    )
    expect(mockGet).toHaveBeenCalledTimes(2)
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('surfaces the message from a 422 coverage error', async () => {
    const systemStore = useSystemStore()
    vi.spyOn(systemStore, 'createVersion').mockRejectedValue({
      type: 'unknown',
      original: { message: 'Release notes must cover exactly the semantic draft changes.' },
    })

    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.find('#ver-string').setValue('0.1')
    await wrapper.find('input[data-note-input="rule:rule1"]').setValue('Clarified')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Release notes must cover exactly the semantic draft changes.')
  })

  it('loads every page of pending changes', async () => {
    mockGet
      .mockResolvedValueOnce({
        ok: true,
        data: {
          data: [makeChange({ id: 'change1', entity_id: 'rule1' })],
          links: {
            first: null,
            last: null,
            prev: null,
            next: '/systems/sys1/modules/mod1/draft-changes?pending=1&page=2',
          },
          meta: { current_page: 1, last_page: 2, per_page: 1, total: 2 },
          draft_revision: 4,
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          data: [
            makeChange({
              id: 'change2',
              entity_id: 'rule2',
              content_before: { title: 'Other old', content: 'Old' },
              content_after: { title: 'Other new', content: 'New' },
            }),
          ],
          links: { first: null, last: null, prev: null, next: null },
          meta: { current_page: 2, last_page: 2, per_page: 1, total: 2 },
          draft_revision: 4,
        },
      })

    const wrapper = mountDialog()
    await flushPromises()

    expect(mockGet).toHaveBeenCalledTimes(2)
    expect(wrapper.find('input[data-note-input="rule:rule1"]').exists()).toBe(true)
    expect(wrapper.find('input[data-note-input="rule:rule2"]').exists()).toBe(true)
  })

  it('shows the review error and retries', async () => {
    mockGet.mockRejectedValueOnce({ type: 'network', message: 'Offline' })
    mockReview()

    const wrapper = mountDialog()
    await flushPromises()

    expect(wrapper.text()).toContain('Offline')

    const retry = wrapper.findAll('button').find((b) => b.text().trim() === 'Retry')
    await retry!.trigger('click')
    await flushPromises()

    expect(mockGet).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('Pending changes')
  })

  it('asks for confirmation instead of closing when Cancel is clicked with unsaved changes', async () => {
    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.find('#ver-string').setValue('0.1')

    const cancel = wrapper.findAll('button').find((b) => b.text().trim() === 'Cancel')
    await cancel!.trigger('click')

    expect(wrapper.emitted('update:open')).toBeUndefined()
    const confirmation = wrapper.findComponent(DiscardChangesDialog)
    expect(confirmation.props('open')).toBe(true)

    confirmation.vm.$emit('confirm')
    await flushPromises()

    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('closes when Cancel is clicked without unsaved changes', async () => {
    const wrapper = mountDialog()
    await flushPromises()

    const cancel = wrapper.findAll('button').find((b) => b.text().trim() === 'Cancel')
    await cancel!.trigger('click')

    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('blocks global shortcuts while open', async () => {
    const shortcutStore = useShortcutStore()
    const wrapper = mountDialog()
    await flushPromises()

    expect(shortcutStore.modalCount).toBe(1)

    await wrapper.setProps({ open: false })
    expect(shortcutStore.modalCount).toBe(0)
  })
})
