<script setup lang="ts">
import { computed } from 'vue'
import { X } from '@lucide/vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'

export interface SupportPickerUnit {
  id: string
  name: string
}

export interface SupportPickerGroup {
  label: string
  units: SupportPickerUnit[]
}

const props = withDefaults(
  defineProps<{
    open: boolean
    groups: SupportPickerGroup[]
    selected: string[]
    disabled?: string[]
    locked?: string[]
  }>(),
  { disabled: () => [], locked: () => [] },
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  toggle: [unitId: string]
  clear: []
}>()

useModalShortcutGuard(() => props.open)

function isSelected(unitId: string): boolean {
  return props.selected.includes(unitId)
}

function isDisabled(unitId: string): boolean {
  return props.disabled.includes(unitId)
}

function isLocked(unitId: string): boolean {
  return props.locked.includes(unitId)
}

const canClear = computed(
  () =>
    props.selected.length > 0 && props.selected.some((unitId) => !isLocked(unitId)),
)

function clear(): void {
  emit('clear')
  emit('update:open', false)
}
</script>

<template>
  <Dialog v-if="props.open" :open="true" @update:open="emit('update:open', $event)">
    <DialogContent
      data-test="support-picker-dialog"
      :show-close-button="false"
      class="flex max-h-[85vh] w-full max-w-md flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
    >
      <div class="flex shrink-0 items-start gap-2 border-b border-border/70 px-3 py-2">
        <div class="min-w-0 flex-1">
          <DialogTitle class="text-xs font-bold uppercase tracking-wide text-foreground">
            Assign support
          </DialogTitle>
          <DialogDescription class="text-[10px] text-muted-foreground">
            Pick one or more in-play formation units or assigned independents as Support.
          </DialogDescription>
        </div>
        <button
          type="button"
          data-test="support-picker-close"
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors active:bg-muted"
          aria-label="Close support picker"
          @click="emit('update:open', false)"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <p
          v-if="props.groups.every((group) => group.units.length === 0)"
          data-test="support-picker-empty"
          class="py-3 text-center text-[11px] text-muted-foreground"
        >
          No in-play units are available for Support.
        </p>
        <template v-else>
          <section v-for="group in props.groups" :key="group.label" class="mb-2 last:mb-0">
            <h4 class="mb-1 text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
              {{ group.label }}
            </h4>
            <div class="grid grid-cols-2 gap-1">
              <button
                v-for="unit in group.units"
                :key="`${group.label}:${unit.id}`"
                type="button"
                data-test="support-picker-option"
                :data-unit-id="unit.id"
                class="flex min-h-9 min-w-0 flex-col items-start justify-center rounded border px-2 py-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                :class="
                  isSelected(unit.id)
                    ? 'border-primary/70 bg-primary/20 text-primary'
                    : 'border-border bg-secondary text-foreground active:bg-muted'
                "
                :disabled="isDisabled(unit.id) || isLocked(unit.id)"
                :aria-pressed="isSelected(unit.id)"
                :aria-label="`Toggle support ${unit.name}`"
                :title="
                  isLocked(unit.id)
                    ? 'Support-only units must stay in Support while in play'
                    : isDisabled(unit.id)
                      ? `${unit.name} is already Support for another formation`
                      : unit.name
                "
                @click="emit('toggle', unit.id)"
              >
                <span class="w-full truncate text-[11px] font-medium">{{ unit.name }}</span>
                <span
                  v-if="isDisabled(unit.id)"
                  class="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Used elsewhere
                </span>
                <span
                  v-else-if="isLocked(unit.id)"
                  class="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Support-only
                </span>
              </button>
            </div>
          </section>
        </template>
      </div>

      <div class="flex shrink-0 items-center gap-2 border-t border-border/70 px-3 py-2">
        <button
          type="button"
          data-test="support-picker-clear"
          class="inline-flex h-8 flex-1 items-center justify-center rounded border border-border bg-secondary text-[10px] font-semibold text-muted-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="!canClear"
          aria-label="Clear support"
          @click="clear"
        >
          Clear support
        </button>
        <button
          type="button"
          data-test="support-picker-done"
          class="inline-flex h-8 flex-1 items-center justify-center rounded bg-primary text-[10px] font-semibold text-primary-foreground transition-opacity"
          aria-label="Done assigning support"
          @click="emit('update:open', false)"
        >
          Done
        </button>
      </div>
    </DialogContent>
  </Dialog>
</template>
