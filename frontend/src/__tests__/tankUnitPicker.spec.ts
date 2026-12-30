import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TankUnitPicker from '@/tools/tank/components/TankUnitPicker.vue'
import type { TankUnitPickerProps } from '@/tools/tank/components/tankUnitPicker'
import { parseAslUnit } from '@/tools/tank/lib/units'
import { useSystemStore } from '@/stores/system'
import { makeGameDatum } from './helpers/fakeContentSource'
import {
  dateRange,
  makeOrdnanceContent,
  makeVehicleContent,
} from './helpers/aslUnitFixtures'
import type { AslUnit } from '@/tools/tank/types'
import type { Module, System } from '@/types/domain'

function makeUnit(
  kind: 'vehicle' | 'ordnance',
  id: string,
  overrides: {
    name: string
    nation: string
    type: string
    counterImage?: string | null
    slug?: string
  },
): AslUnit {
  const content =
    kind === 'vehicle'
      ? makeVehicleContent({
          id,
          kind: 'vehicle',
          slug: overrides.slug ?? id,
          name: overrides.name,
          nation: overrides.nation,
          type: overrides.type,
          counter_image: overrides.counterImage ?? null,
          dates: dateRange(1943, 1945),
        })
      : makeOrdnanceContent({
          id,
          kind: 'ordnance',
          slug: overrides.slug ?? id,
          name: overrides.name,
          nation: overrides.nation,
          type: overrides.type,
          counter_image: overrides.counterImage ?? null,
          dates: dateRange(1943, 1945),
        })
  const datum = makeGameDatum(id, {
    module_id: 'core',
    type: kind,
    slug: overrides.slug ?? id,
    name: overrides.name,
    content: content as unknown as Record<string, unknown>,
  })
  const unit = parseAslUnit(datum)
  if (!unit) throw new Error(`expected parsed ${kind} ${id}`)
  return unit
}

const panther = makeUnit('vehicle', 'v-panther', {
  name: 'Panther',
  nation: 'german',
  type: 'MT',
  slug: 'german_panther',
  counterImage: 'german_panther.png',
})
const pantherA = makeUnit('vehicle', 'v-panther-a', {
  name: 'Panther Ausf. A',
  nation: 'german',
  type: 'MT',
})
const pantherII = makeUnit('vehicle', 'v-panther-ii', {
  name: 'Panther II',
  nation: 'german',
  type: 'MT',
})
const camoPanther = makeUnit('vehicle', 'v-camo-panther', {
  name: 'Camouflaged Panther',
  nation: 'german',
  type: 'MT',
})
const m4 = makeUnit('vehicle', 'v-m4', {
  name: 'M4 Sherman',
  nation: 'us',
  type: 'MT',
})
const bazooka = makeUnit('ordnance', 'o-bazooka', {
  name: 'Bazooka',
  nation: 'us',
  type: 'AT',
})

const allUnits = [panther, camoPanther, bazooka, pantherII, m4, pantherA]

function seedMediaContext(pinia: ReturnType<typeof createPinia>): void {
  setActivePinia(pinia)
  const systemStore = useSystemStore()
  systemStore.currentSystem = { id: 'sys1', slug: 'asl' } as unknown as System
  systemStore.modulesBySystem = {
    sys1: [{ id: 'core', slug: 'core' } as unknown as Module],
  }
}

function mountPicker(
  props: Partial<{
    modelValue: string | null
    options: readonly AslUnit[]
    selectedUnit: AslUnit | null
    label: string
    placeholder: string
    allowNull: boolean
    nullOptionLabel: string
    disabled: boolean
    disabledReason: string | null
    emptyMessage: string
    noResultsMessage: string
    testId: string
  }> = {},
) {
  const pinia = createPinia()
  seedMediaContext(pinia)
  return mount(TankUnitPicker, {
    props: {
      modelValue: null,
      options: allUnits,
      selectedUnit: null,
      label: 'Attacker',
      ...props,
    },
    global: { plugins: [pinia] },
  })
}

async function openPicker(wrapper: ReturnType<typeof mountPicker>) {
  const input = wrapper.find('[data-test="tank-unit-picker-input"]')
  await input.trigger('focus')
  await nextTick()
  return input
}

function optionNames(wrapper: ReturnType<typeof mountPicker>): string[] {
  return wrapper
    .findAll('[role="option"] [data-test="tank-unit-picker-option-name"]')
    .map((name) => name.text())
}

function mountControlledPicker(
  initialValue: string | null = null,
  props: Partial<TankUnitPickerProps> = {},
) {
  const pinia = createPinia()
  seedMediaContext(pinia)
  const value = ref<string | null>(initialValue)
  const selectedUnit = computed(
    () => allUnits.find((unit) => unit.id === value.value) ?? null,
  )
  const wrapper = mount(
    defineComponent({
      components: { TankUnitPicker },
      setup: () => ({
        value,
        selectedUnit,
        options: allUnits,
        pickerProps: props,
      }),
      template: `
        <TankUnitPicker
          v-model="value"
          :options="options"
          :selected-unit="selectedUnit"
          label="Attacker"
          v-bind="pickerProps"
        />
      `,
    }),
    { global: { plugins: [pinia] } },
  )
  return { wrapper, value }
}

describe('TankUnitPicker', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('searches immediately by unit name only and ranks exact, prefix, contains, then alphabetical', async () => {
    const wrapper = mountPicker()
    const input = await openPicker(wrapper)

    await input.setValue('  pAnThEr  ')
    await nextTick()
    expect(optionNames(wrapper)).toEqual([
      'Panther',
      'Panther Ausf. A',
      'Panther II',
      'Camouflaged Panther',
    ])
    expect(wrapper.find('[data-test="tank-unit-picker-count"]').text()).toBe('4 units')

    await input.setValue('german')
    await nextTick()
    expect(optionNames(wrapper)).toEqual([])
    expect(wrapper.find('[data-test="tank-unit-picker-empty"]').text()).toBe(
      'No units match your search.',
    )

    await input.setValue('MT')
    await nextTick()
    expect(optionNames(wrapper)).toEqual([])
    expect(wrapper.find('[data-test="tank-unit-picker-count"]').text()).toBe('0 units')
  })

  it('shows counter thumbnail, name, and nation/type metadata in rows', async () => {
    const wrapper = mountPicker()
    await openPicker(wrapper)

    const row = wrapper
      .findAll('[role="option"]')
      .find((option) => option.attributes('data-unit-id') === 'v-panther')
    expect(row).toBeDefined()
    expect(row!.find('[data-test="tank-unit-picker-option-name"]').text()).toBe('Panther')
    expect(row!.find('[data-test="tank-unit-picker-option-meta"]').text()).toBe('German · MT')
    const thumbnail = row!.find('[data-test="tank-reference-row-thumbnail"]')
    expect(thumbnail.exists()).toBe(true)
    expect(thumbnail.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/german_panther\.png$/,
    )
    expect(thumbnail.attributes('alt')).toBe('Panther counter')

    const ordnanceRow = wrapper
      .findAll('[role="option"]')
      .find((option) => option.attributes('data-unit-id') === 'o-bazooka')
    expect(ordnanceRow!.find('[data-test="tank-unit-picker-option-meta"]').text()).toBe(
      'US · AT',
    )
  })

  it('always shows the explicitly selected unit while closed even when absent from options', async () => {
    const wrapper = mountPicker({
      modelValue: panther.id,
      selectedUnit: panther,
      options: [m4],
    })
    const input = wrapper.find('[data-test="tank-unit-picker-input"]')
    expect((input.element as HTMLInputElement).value).toBe('Panther')

    await input.trigger('focus')
    await nextTick()
    expect(optionNames(wrapper)).toEqual(['M4 Sherman'])

    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect((input.element as HTMLInputElement).value).toBe('Panther')
  })

  it('closes the listbox on outside click, Escape, and Tab, and keeps focus-free option clicks', async () => {
    const wrapper = mountPicker()
    const input = await openPicker(wrapper)

    expect(wrapper.find('[role="listbox"]').exists()).toBe(true)
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect(input.attributes('aria-expanded')).toBe('false')

    await input.trigger('focus')
    await nextTick()
    await input.trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)

    await input.trigger('focus')
    await nextTick()
    await input.setValue('panther')
    await nextTick()
    await input.trigger('keydown', { key: 'Tab' })
    await nextTick()
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('supports keyboard navigation with combobox/listbox/option ARIA and selects the active unit', async () => {
    const wrapper = mountPicker()
    const input = wrapper.find('[data-test="tank-unit-picker-input"]')

    expect(input.attributes('role')).toBe('combobox')
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.attributes('aria-controls')).toBeDefined()

    await input.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(input.attributes('aria-expanded')).toBe('true')
    const listbox = wrapper.find('[role="listbox"]')
    expect(listbox.exists()).toBe(true)
    expect(input.attributes('aria-controls')).toBe(listbox.attributes('id'))
    expect(listbox.attributes('aria-label')).toBe('Attacker options')

    const options = wrapper.findAll('[role="option"]')
    expect(options).toHaveLength(allUnits.length)
    expect(options[0]!.attributes('aria-selected')).toBe('false')
    expect(options[0]!.classes()).toContain('bg-primary/15')
    expect(input.attributes('aria-activedescendant')).toBe(options[0]!.attributes('id'))

    await input.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    const secondSelections = wrapper.findAll('[role="option"]')
    expect(secondSelections[1]!.attributes('aria-selected')).toBe('false')
    expect(secondSelections[0]!.attributes('aria-selected')).toBe('false')
    expect(secondSelections[1]!.classes()).toContain('bg-primary/15')
    expect(input.attributes('aria-activedescendant')).toBe(
      secondSelections[1]!.attributes('id'),
    )

    await input.trigger('keydown', { key: 'ArrowUp' })
    await input.trigger('keydown', { key: 'ArrowUp' })
    await nextTick()
    const lastSelection = wrapper.findAll('[role="option"]')
    expect(lastSelection[allUnits.length - 1]!.attributes('aria-selected')).toBe('false')
    expect(input.attributes('aria-activedescendant')).toBe(
      lastSelection[allUnits.length - 1]!.attributes('id'),
    )

    await input.trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(wrapper.emitted('update:modelValue')).toEqual([[pantherII.id]])
    expect(wrapper.emitted('select')).toEqual([[pantherII]])
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
  })

  it('marks only the selected option aria-selected while keyboard highlight moves independently', async () => {
    const { wrapper } = mountControlledPicker(panther.id)
    const input = wrapper.find('[data-test="tank-unit-picker-input"]')
    await input.trigger('focus')
    await nextTick()

    const initial = wrapper.findAll('[role="option"]')
    const selectedIndex = initial.findIndex(
      (option) => option.attributes('data-unit-id') === panther.id,
    )
    expect(selectedIndex).toBeGreaterThanOrEqual(0)
    expect(initial[selectedIndex]!.attributes('aria-selected')).toBe('true')
    expect(initial[selectedIndex]!.classes()).toContain('bg-primary/15')
    expect(input.attributes('aria-activedescendant')).toBe(
      initial[selectedIndex]!.attributes('id'),
    )
    expect(initial.filter((option) => option.attributes('aria-selected') === 'true')).toHaveLength(
      1,
    )

    await input.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    const moved = wrapper.findAll('[role="option"]')
    const activeIndex = (selectedIndex + 1) % moved.length
    expect(moved[selectedIndex]!.attributes('aria-selected')).toBe('true')
    expect(moved[activeIndex]!.attributes('aria-selected')).toBe('false')
    expect(moved[activeIndex]!.classes()).toContain('bg-primary/15')
    expect(moved[selectedIndex]!.classes()).not.toContain('bg-primary/15')
    expect(input.attributes('aria-activedescendant')).toBe(moved[activeIndex]!.attributes('id'))
  })

  it('updates the selected unit name while closed and emits selection changes', async () => {
    const { wrapper, value } = mountControlledPicker(panther.id)
    const input = wrapper.find('[data-test="tank-unit-picker-input"]')
    expect((input.element as HTMLInputElement).value).toBe('Panther')

    await input.trigger('focus')
    await input.setValue('bazooka')
    await nextTick()
    expect(optionNames(wrapper as unknown as ReturnType<typeof mountPicker>)).toEqual([
      'Bazooka',
    ])
    await wrapper.find('[role="option"]').trigger('click')
    await nextTick()

    expect(value.value).toBe(bazooka.id)
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect((input.element as HTMLInputElement).value).toBe('Bazooka')
  })

  it('clears the selection with an accessible clear button', async () => {
    const { wrapper, value } = mountControlledPicker(panther.id)
    const picker = wrapper.findComponent(TankUnitPicker)
    const clear = wrapper.find('[data-test="tank-unit-picker-clear"]')
    expect(clear.attributes('aria-label')).toBe('Clear Attacker')

    await clear.trigger('click')
    await nextTick()
    expect(value.value).toBeNull()
    expect(picker.emitted('update:modelValue')).toEqual([[null]])
    expect(picker.emitted('select')).toEqual([[null]])
    const input = wrapper.find('[data-test="tank-unit-picker-input"]')
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('[data-test="tank-unit-picker-clear"]').exists()).toBe(false)
  })

  it('offers an optional manual/null option that emits null and remains visible while closed', async () => {
    const { wrapper, value } = mountControlledPicker(panther.id, {
      allowNull: true,
      nullOptionLabel: 'Manual profile',
    })
    const picker = wrapper.findComponent(TankUnitPicker)
    const input = wrapper.find('[data-test="tank-unit-picker-input"]')
    await input.trigger('focus')
    await input.setValue('panther')
    await nextTick()

    const nullOption = wrapper.find('[role="option"][data-null-option="true"]')
    expect(nullOption.exists()).toBe(true)
    expect(nullOption.text()).toBe('Manual profile')
    expect(wrapper.findAll('[role="option"]')).toHaveLength(5)

    await nullOption.trigger('click')
    await nextTick()
    expect(value.value).toBeNull()
    expect(picker.emitted('select')).toEqual([[null]])
    expect((input.element as HTMLInputElement).value).toBe('Manual profile')

    await input.trigger('focus')
    await input.setValue('no-such-unit')
    await nextTick()
    const nullOptionAfterSearch = wrapper.find('[role="option"][data-null-option="true"]')
    expect(nullOptionAfterSearch.exists()).toBe(true)
    expect(nullOptionAfterSearch.attributes('aria-selected')).toBe('true')
    expect(wrapper.find('[data-test="tank-unit-picker-empty"]').text()).toBe(
      'No units match your search.',
    )
  })

  it('shows a disabled state with its visible and accessible reason without opening', async () => {
    const reason = 'Mortar attacks use Area Target Type; target vehicle selection is disabled.'
    const wrapper = mountPicker({
      modelValue: panther.id,
      selectedUnit: panther,
      disabled: true,
      disabledReason: reason,
    })
    const input = wrapper.find('[data-test="tank-unit-picker-input"]')
    expect(input.attributes('disabled')).toBeDefined()
    expect(input.attributes('title')).toBe(reason)
    const reasonNode = wrapper.find('[data-test="tank-unit-picker-disabled-reason"]')
    expect(reasonNode.text()).toBe(reason)
    expect(input.attributes('aria-describedby')).toBe(reasonNode.attributes('id'))
    expect((input.element as HTMLInputElement).value).toBe('Panther')

    await input.trigger('focus')
    await input.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-unit-picker-clear"]').exists()).toBe(false)
  })

  it('renders empty and no-results states with zero result counts', async () => {
    const empty = mountPicker({
      options: [],
      emptyMessage: 'No attacker units are available.',
    })
    await openPicker(empty)
    expect(empty.find('[data-test="tank-unit-picker-count"]').text()).toBe('0 units')
    expect(empty.find('[data-test="tank-unit-picker-empty"]').text()).toBe(
      'No attacker units are available.',
    )

    const wrapper = mountPicker({
      noResultsMessage: 'No matching units.',
    })
    const input = await openPicker(wrapper)
    await input.setValue('zzz')
    await nextTick()
    expect(wrapper.find('[data-test="tank-unit-picker-count"]').text()).toBe('0 units')
    expect(wrapper.find('[data-test="tank-unit-picker-empty"]').text()).toBe(
      'No matching units.',
    )
  })

  it('keeps two picker instances independent with separate search and selection state', async () => {
    const pinia = createPinia()
    seedMediaContext(pinia)
    const attacker = ref<string | null>(null)
    const target = ref<string | null>(null)
    const wrapper = mount(
      defineComponent({
        components: { TankUnitPicker },
        setup: () => ({ attacker, target, options: allUnits }),
        template: `
          <div>
            <TankUnitPicker
              v-model="attacker"
              :options="options"
              label="Attacker"
              test-id="attacker-picker"
            />
            <TankUnitPicker
              v-model="target"
              :options="options"
              label="Target"
              test-id="target-picker"
            />
          </div>
        `,
      }),
      { global: { plugins: [pinia] } },
    )

    const attackerInput = wrapper.find('[data-test="attacker-picker-input"]')
    const targetInput = wrapper.find('[data-test="target-picker-input"]')
    await attackerInput.trigger('focus')
    await attackerInput.setValue('panther')
    await nextTick()
    expect(
      wrapper
        .findAll('[data-test="attacker-picker-option-name"]')
        .map((name) => name.text()),
    ).toEqual(['Panther', 'Panther Ausf. A', 'Panther II', 'Camouflaged Panther'])
    expect(wrapper.find('[data-test="target-picker-listbox"]').exists()).toBe(false)

    await targetInput.trigger('focus')
    await targetInput.setValue('bazooka')
    await nextTick()
    expect(
      wrapper
        .findAll('[data-test="target-picker-option-name"]')
        .map((name) => name.text()),
    ).toEqual(['Bazooka'])
    expect(
      wrapper
        .findAll('[data-test="attacker-picker-option-name"]')
        .map((name) => name.text()),
    ).toEqual(['Panther', 'Panther Ausf. A', 'Panther II', 'Camouflaged Panther'])

    await wrapper.find('[data-test="target-picker-option"]').trigger('click')
    await nextTick()
    expect(attacker.value).toBeNull()
    expect(target.value).toBe(bazooka.id)
  })
})
