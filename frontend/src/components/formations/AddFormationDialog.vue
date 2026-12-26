<script setup lang="ts">
import { computed } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import type { FormationRosterFormation } from '@/types/formation'

const props = defineProps<{
  open: boolean
  sideName: string
  formations: FormationRosterFormation[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  select: [formationId: string]
}>()

useModalShortcutGuard(() => props.open)

const sideName = computed(() => props.sideName)

function selectFormation(formationId: string): void {
  emit('select', formationId)
  emit('update:open', false)
}
</script>

<template>
  <Dialog
    v-if="props.open"
    :open="true"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent data-test="add-formation-dialog" class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Add {{ sideName }} formations</DialogTitle>
        <DialogDescription>Choose a roster formation to track in play.</DialogDescription>
      </DialogHeader>

      <p
        v-if="props.formations.length === 0"
        data-test="add-formation-empty"
        class="text-sm text-muted-foreground"
      >
        All {{ sideName }} formations are already in play.
      </p>
      <ul v-else data-test="add-formation-list" class="max-h-[60vh] space-y-1 overflow-y-auto">
        <li v-for="formation in props.formations" :key="formation.id">
          <button
            type="button"
            data-test="add-formation-option"
            :data-formation-id="formation.id"
            class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-foreground/90 transition-colors hover:bg-muted/50 hover:text-foreground"
            @click="selectFormation(formation.id)"
          >
            <span
              data-test="add-formation-colour"
              :data-colour="formation.color"
              class="h-3 w-3 shrink-0 rounded-sm border border-border/70"
              :style="{ backgroundColor: formation.color }"
              role="img"
              :aria-label="`Formation colour ${formation.color}`"
              :title="`Formation colour ${formation.color}`"
            />
            <span class="min-w-0 flex-1 truncate">{{ formation.name }}</span>
          </button>
        </li>
      </ul>
    </DialogContent>
  </Dialog>
</template>
