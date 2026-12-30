<script setup lang="ts">
import type { AslAmmoDetailEntry } from '@/tools/tank/types'

const props = defineProps<{
  ammo: AslAmmoDetailEntry[]
}>()
</script>

<template>
  <div data-test="tank-reference-ammo" class="space-y-1.5">
    <div
      v-for="(entry, entryIndex) in props.ammo"
      :key="`${entry.type}-${entryIndex}`"
      role="group"
      data-test="tank-reference-ammo-entry"
      :data-ammo-type="entry.type"
      :aria-label="entry.accessibleLabel"
      class="rounded border border-border/70 bg-muted/20 p-1.5"
    >
      <div class="flex flex-wrap items-center gap-1">
        <span
          data-test="tank-reference-ammo-type"
          class="rounded bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold text-primary"
        >
          {{ entry.type }}
        </span>
        <span
          v-if="entry.theater"
          data-test="tank-reference-ammo-theater"
          class="rounded border border-border/70 bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
        >
          {{ entry.theater }}
        </span>
        <span
          v-for="(unknown, unknownIndex) in entry.unknownTokens"
          :key="`entry-unknown-${unknownIndex}`"
          data-test="tank-reference-ammo-unknown"
          class="rounded border border-dashed border-border/70 px-1 py-0.5 text-[10px] italic text-muted-foreground"
        >
          unparsed: {{ unknown }}
        </span>
      </div>
      <div v-if="entry.schedules.length > 0" class="mt-1 space-y-0.5">
        <div
          v-for="(schedule, scheduleIndex) in entry.schedules"
          :key="scheduleIndex"
          data-test="tank-reference-ammo-schedule"
          class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5"
        >
          <span
            data-test="tank-reference-ammo-depletion"
            class="text-base font-bold tabular-nums text-foreground"
          >
            {{ schedule.numberDisplay }}
          </span>
          <span
            data-test="tank-reference-ammo-availability"
            class="text-[11px] text-muted-foreground"
          >
            {{ schedule.availability }}
          </span>
          <span
            v-if="schedule.theater && schedule.theater !== entry.theater"
            data-test="tank-reference-ammo-schedule-theater"
            class="rounded border border-border/70 bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
          >
            {{ schedule.theater }}
          </span>
          <span
            v-for="(unknown, unknownIndex) in schedule.unknownTokens"
            :key="`schedule-unknown-${unknownIndex}`"
            data-test="tank-reference-ammo-unknown"
            class="rounded border border-dashed border-border/70 px-1 py-0.5 text-[10px] italic text-muted-foreground"
          >
            unparsed: {{ unknown }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
