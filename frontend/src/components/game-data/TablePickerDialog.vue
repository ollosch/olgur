<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import type { GameDatum } from '@/types/domain'

const props = defineProps<{
  open: boolean
  tables: GameDatum[]
}>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  select: [table: GameDatum]
}>()

const query = ref('')

const filteredTables = computed((): GameDatum[] => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return props.tables
  return props.tables.filter(
    (table) =>
      table.name.toLowerCase().includes(needle) || table.slug.toLowerCase().includes(needle),
  )
})

useModalShortcutGuard(() => props.open)

watch(
  () => props.open,
  (open) => {
    if (!open) query.value = ''
  },
)

function selectTable(table: GameDatum): void {
  emit('select', table)
  emit('update:open', false)
}
</script>

<template>
  <Dialog
    v-if="props.open"
    :open="true"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent data-test="table-picker-dialog" class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Tables</DialogTitle>
        <DialogDescription>Choose a table to open.</DialogDescription>
      </DialogHeader>

      <input
        v-model="query"
        type="search"
        data-test="table-picker-search"
        placeholder="Search tables…"
        aria-label="Search tables"
        class="h-8 w-full rounded-md border border-input bg-background px-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
      />

      <div class="max-h-[60vh] overflow-y-auto">
        <p
          v-if="filteredTables.length === 0"
          data-test="table-picker-empty"
          class="text-sm text-muted-foreground"
        >
          No tables found.
        </p>
        <ul v-else data-test="table-picker-list" class="space-y-1">
          <li v-for="table in filteredTables" :key="table.id">
            <button
              type="button"
              data-test="table-picker-item"
              :data-table-slug="table.slug"
              class="w-full rounded-md px-2 py-1.5 text-left text-sm text-foreground/90 transition-colors hover:bg-muted/50 hover:text-foreground"
              @click="selectTable(table)"
            >
              {{ table.name }}
            </button>
          </li>
        </ul>
      </div>
    </DialogContent>
  </Dialog>
</template>
