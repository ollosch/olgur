import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import AddFormationDialog from '@/tools/formation-manager/components/AddFormationDialog.vue'
import { dialogStubs } from './helpers/dialogStubs'
import { makeFormationRoster } from './helpers/formationFixtures'

function mountDialog(
  options: {
    open?: boolean
    formations?: ReturnType<typeof makeFormationRoster>['sides'][number]['formations']
  } = {},
) {
  return mount(AddFormationDialog, {
    props: {
      open: options.open ?? true,
      sideName: 'Allies',
      formations: options.formations ?? makeFormationRoster().sides[0]!.formations,
    },
    global: {
      plugins: [createPinia()],
      stubs: dialogStubs(),
    },
  })
}

describe('AddFormationDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('adds a formation without closing the dialog', async () => {
    const wrapper = mountDialog()

    await wrapper
      .find('[data-test="add-formation-option"][data-formation-id="cca-4-arm-bde"]')
      .trigger('click')

    expect(wrapper.emitted('select')).toEqual([['cca-4-arm-bde']])
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('shows the empty message when no formations remain', () => {
    const wrapper = mountDialog({ formations: [] })

    expect(wrapper.find('[data-test="add-formation-empty"]').text()).toBe(
      'All Allies formations are already in play.',
    )
  })

  it('still closes through the shared dialog interface', () => {
    const wrapper = mountDialog()

    wrapper.findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)

    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })
})
