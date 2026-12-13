<script setup lang="ts" generic="T extends { id: string }">
import { Field, FieldLabel } from '@/components/ui/field'

interface Props {
  /** The selected parent, or null to show the search input. */
  selected: T | null
  error?: string
  hint?: string
}

defineProps<Props>()
const emit = defineEmits<{
  clear: []
}>()
</script>

<template>
  <Field>
    <FieldLabel>Parent</FieldLabel>

    <!-- Selected parent display -->
    <div
      v-if="selected"
      class="flex items-center gap-2 rounded-md border border-input bg-muted/40 px-3 py-2 text-sm"
    >
      <slot name="selected" :parent="selected" />
      <button
        type="button"
        class="ml-auto text-muted-foreground hover:text-foreground transition-colors shrink-0"
        title="Clear parent"
        @click="emit('clear')"
      >
        ✕
      </button>
    </div>

    <!-- Search input + floating dropdown -->
    <slot v-else name="search" />

    <div v-if="error" class="text-destructive text-sm">
      {{ error }}
    </div>
    <p v-if="hint" class="text-muted-foreground text-xs">
      {{ hint }}
    </p>
  </Field>
</template>
