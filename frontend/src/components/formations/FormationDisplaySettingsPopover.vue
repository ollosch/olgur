<script setup lang="ts">
import type {
  FormationDisplayPreferenceKey,
  FormationDisplayPreferences,
} from '@/lib/formationDisplayPreferences'

const props = defineProps<{
  preferences: FormationDisplayPreferences
}>()

const emit = defineEmits<{
  toggle: [key: FormationDisplayPreferenceKey]
}>()

const options: { key: FormationDisplayPreferenceKey; label: string }[] = [
  { key: 'fatigue', label: 'Fatigue' },
  { key: 'artillery', label: 'Artillery' },
  { key: 'msr', label: 'MSR' },
  { key: 'preparedDefense', label: 'Prepared Defense' },
  { key: 'done', label: 'Done' },
]
</script>

<template>
  <div
    data-test="formation-display-settings-popover"
    role="dialog"
    aria-label="Formation Manager display settings"
    class="absolute top-full right-0 z-50 mt-1 w-56 rounded-md border border-border bg-popover p-2 text-xs text-popover-foreground shadow-md"
  >
    <p class="mb-1 px-1 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
      Display
    </p>
    <div class="space-y-1">
      <button
        v-for="option in options"
        :key="option.key"
        type="button"
        :data-test="`formation-display-toggle-${option.key}`"
        :aria-pressed="props.preferences[option.key]"
        :aria-label="`Toggle ${option.label}`"
        :title="`${props.preferences[option.key] ? 'Hide' : 'Show'} ${option.label}`"
        class="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left transition-colors active:bg-muted"
        :class="props.preferences[option.key] ? 'text-foreground' : 'text-muted-foreground'"
        @click="emit('toggle', option.key)"
      >
        <span>{{ option.label }}</span>
        <span class="text-[9px] font-semibold uppercase tracking-wide">
          {{ props.preferences[option.key] ? 'On' : 'Off' }}
        </span>
      </button>
    </div>
  </div>
</template>
