<script setup lang="ts">
import { formatSignedInteger } from '@/lib/tablePicker'

defineOptions({ name: 'BlockPickerTotal' })

defineProps<{
  total: number
}>()
</script>

<template>
  <div
    data-block-picker-total
    class="flex items-center justify-end gap-2 rounded-lg border border-border bg-muted/20 px-3 py-1.5 text-xs text-muted-foreground"
  >
    <span>Selected total</span>
    <span data-picker-total-value class="font-semibold tabular-nums text-foreground">
      {{ formatSignedInteger(total) }}
    </span>
  </div>
</template>
