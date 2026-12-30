<script setup lang="ts">
import { X } from '@lucide/vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'

export interface IndependentAssignmentFormation {
  id: string
  name: string
}

const props = withDefaults(
  defineProps<{
    open: boolean
    unitName: string
    currentFormationId: string | null
    formations: IndependentAssignmentFormation[]
    unassignLocked?: boolean
  }>(),
  { unassignLocked: false },
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  select: [formationId: string | null]
}>()

useModalShortcutGuard(() => props.open)

function choose(formationId: string | null): void {
  emit('select', formationId)
  emit('update:open', false)
}
</script>

<template>
  <Dialog v-if="props.open" :open="true" @update:open="emit('update:open', $event)">
    <DialogContent
      data-test="independent-assignment-dialog"
      :show-close-button="false"
      class="flex max-h-[85vh] w-full max-w-md flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
    >
      <div class="flex shrink-0 items-start gap-2 border-b border-border/70 px-3 py-2">
        <div class="min-w-0 flex-1">
          <DialogTitle class="text-xs font-bold uppercase tracking-wide text-foreground">
            Assign independent unit
          </DialogTitle>
          <DialogDescription class="text-[10px] text-muted-foreground">
            Choose an in-play formation on this side for {{ props.unitName }}.
          </DialogDescription>
        </div>
        <button
          type="button"
          data-test="independent-assignment-close"
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors active:bg-muted"
          aria-label="Close assignment picker"
          @click="emit('update:open', false)"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <div class="grid gap-1">
          <button
            type="button"
            data-test="independent-assignment-option"
            data-formation-id="unassigned"
            class="flex min-h-9 items-center justify-between rounded border px-2 py-1.5 text-left text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
            :class="
              props.currentFormationId === null
                ? 'border-primary/70 bg-primary/20 text-primary'
                : 'border-border bg-secondary text-foreground active:bg-muted'
            "
            :disabled="props.unassignLocked"
            :aria-pressed="props.currentFormationId === null"
            :aria-label="
              props.unassignLocked
                ? 'Support-only units must stay assigned while in play'
                : 'Leave unassigned'
            "
            :title="
              props.unassignLocked
                ? 'Support-only units must stay assigned to a formation while in play; move to waiting to unassign'
                : 'Leave unassigned'
            "
            @click="choose(null)"
          >
            Unassigned
          </button>
          <button
            v-for="formation in props.formations"
            :key="formation.id"
            type="button"
            data-test="independent-assignment-option"
            :data-formation-id="formation.id"
            class="flex min-h-9 items-center justify-between rounded border px-2 py-1.5 text-left text-[11px] font-medium transition-colors"
            :class="
              props.currentFormationId === formation.id
                ? 'border-primary/70 bg-primary/20 text-primary'
                : 'border-border bg-secondary text-foreground active:bg-muted'
            "
            :aria-pressed="props.currentFormationId === formation.id"
            :aria-label="`Assign to ${formation.name}`"
            @click="choose(formation.id)"
          >
            {{ formation.name }}
          </button>
        </div>
        <p
          v-if="props.formations.length === 0"
          data-test="independent-assignment-empty"
          class="mt-2 text-center text-[10px] text-muted-foreground"
        >
          No formations are in play on this side.
        </p>
      </div>
    </DialogContent>
  </Dialog>
</template>
