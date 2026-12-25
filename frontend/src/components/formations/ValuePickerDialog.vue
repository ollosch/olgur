<script setup lang="ts">
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'

export interface PickerOption {
  value: string
  label: string
  hint?: string
}

const props = defineProps<{
  open: boolean
  title: string
  description?: string
  options: PickerOption[]
  selected: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  select: [value: string]
}>()

useModalShortcutGuard(() => props.open)

function choose(value: string): void {
  emit('select', value)
  emit('update:open', false)
}
</script>

<template>
  <Dialog
    v-if="props.open"
    :open="true"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent
      data-test="value-picker-dialog"
      :show-close-button="false"
      class="flex w-full max-w-sm flex-col gap-0 overflow-hidden p-0 sm:max-w-sm"
    >
      <div class="border-b border-border/70 bg-background/80 px-3 py-2">
        <DialogTitle class="text-xs font-bold uppercase tracking-wide text-foreground">
          {{ props.title }}
        </DialogTitle>
        <DialogDescription v-if="props.description" class="text-[10px] text-muted-foreground">
          {{ props.description }}
        </DialogDescription>
      </div>

      <div class="grid grid-cols-3 gap-1.5 p-3">
        <button
          v-for="option in props.options"
          :key="option.value"
          type="button"
          data-test="value-picker-option"
          :data-value="option.value"
          class="flex min-h-11 flex-col items-center justify-center rounded border text-sm font-bold tabular-nums transition-colors"
          :class="
            props.selected === option.value
              ? 'border-primary/70 bg-primary/20 text-primary'
              : 'border-border bg-secondary text-foreground active:bg-muted'
          "
          :aria-pressed="props.selected === option.value"
          :aria-label="`Select ${option.label}`"
          @click="choose(option.value)"
        >
          {{ option.label }}
          <span v-if="option.hint" class="text-[9px] font-normal text-muted-foreground">
            {{ option.hint }}
          </span>
        </button>
      </div>
    </DialogContent>
  </Dialog>
</template>
