<script setup lang="ts">
import { computed } from 'vue'
import { Check } from '@lucide/vue'
import { useProofreadStore } from '@/stores/proofread'
import type { ProofreadEntityType } from '@/types/domain'

interface Props {
  entityType: ProofreadEntityType
  entityId: string
}

type ProofreadBand = 'red' | 'yellow' | 'green'

const props = defineProps<Props>()

const proofreadStore = useProofreadStore()

const count = computed(() => proofreadStore.countFor(props.entityType, props.entityId))
const marked = computed(() => proofreadStore.hasMarked(props.entityType, props.entityId))

const band = computed((): ProofreadBand => {
  const threshold = proofreadStore.threshold
  if (count.value >= threshold) return 'green'
  if (count.value * 2 < threshold) return 'red'
  return 'yellow'
})

const bandClass = computed(
  (): string =>
    ({
      red: 'text-red-500',
      yellow: 'text-yellow-500',
      green: 'text-green-500',
    })[band.value],
)

const accessibleLabel = computed((): string =>
  marked.value ? 'Remove proofread mark' : 'Add proofread mark',
)

function toggle(): void {
  if (marked.value) {
    proofreadStore.remove(props.entityType, props.entityId)
  } else {
    proofreadStore.record(props.entityType, props.entityId)
  }
}
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] font-mono transition-colors hover:bg-muted/40 shrink-0"
    :class="bandClass"
    :title="accessibleLabel"
    :aria-label="accessibleLabel"
    :aria-pressed="marked"
    :data-proofread-band="band"
    @click.stop="toggle"
  >
    <Check class="w-3 h-3" />
    <span>{{ count }}</span>
  </button>
</template>
