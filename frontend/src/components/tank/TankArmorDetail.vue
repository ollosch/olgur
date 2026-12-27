<script setup lang="ts">
import type { AslArmorCellState, AslArmorDetail } from '@/types/asl'

const props = defineProps<{
  armor: AslArmorDetail
  unitName: string
}>()

function armorCellClasses(state: AslArmorCellState): string {
  switch (state) {
    case 'unarmored':
      return 'border-dashed bg-muted/30 text-muted-foreground'
    case 'partial-unarmored':
      return 'border-dashed border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-400'
    case 'unsupported':
      return 'border-dashed border-destructive/50 bg-destructive/10 text-destructive'
    case 'armored':
      return 'border-border bg-primary/10 text-foreground'
    default: {
      const exhaustive: never = state
      return exhaustive
    }
  }
}

function armorRawDisplay(raw: { af: string; ta: string }): string {
  const parts = [raw.af.trim(), raw.ta.trim()].filter((part) => part !== '')
  return parts.length > 0 ? parts.join(' / ') : 'not listed'
}
</script>

<template>
  <div data-test="tank-reference-armor" class="space-y-1.5">
    <div class="flex flex-wrap items-center gap-1.5">
      <span
        data-test="tank-reference-armor-status"
        :data-armor-status="props.armor.status"
        class="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
        :class="
          props.armor.status === 'unsupported'
            ? 'bg-destructive/10 text-destructive'
            : props.armor.status === 'unarmored'
              ? 'border border-dashed border-border bg-muted/30 text-muted-foreground'
              : props.armor.status === 'partial'
                ? 'border border-dashed border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                : 'bg-primary/15 text-primary'
        "
      >
        {{ props.armor.statusLabel }}
      </span>
      <span
        v-if="props.armor.partialSummary"
        data-test="tank-reference-armor-partial"
        class="text-[10px] text-muted-foreground"
      >
        {{ props.armor.partialSummary }}
      </span>
    </div>

    <table
      data-test="tank-reference-armor-grid"
      class="w-full max-w-[16rem] border-separate border-spacing-1 text-center text-[11px]"
      :aria-label="`Armor factors for ${props.unitName}`"
    >
      <thead>
        <tr>
          <th scope="col" class="sr-only">Aspect</th>
          <th
            v-for="column in props.armor.columns"
            :key="column.facing"
            scope="col"
            class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
          >
            {{ column.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in props.armor.rows" :key="row.aspect">
          <th
            scope="row"
            class="pr-1 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
          >
            {{ row.label }}
          </th>
          <td v-for="cell in row.cells" :key="cell.facing" class="p-0">
            <span
              data-test="tank-reference-armor-cell"
              :data-facing="cell.facing"
              :data-aspect="cell.aspect"
              :data-armor-state="cell.state"
              :data-af="cell.af !== null ? String(cell.af) : undefined"
              :aria-label="cell.accessibleLabel"
              :title="cell.accessibleLabel"
              class="flex min-h-8 items-center justify-center rounded border text-xs font-bold tabular-nums"
              :class="armorCellClasses(cell.state)"
            >
              <span aria-hidden="true">{{ cell.display }}</span>
              <span class="sr-only">{{ cell.accessibleLabel }}</span>
            </span>
          </td>
        </tr>
      </tbody>
    </table>

    <div
      v-if="props.armor.adjustments.length > 0"
      class="flex flex-wrap items-center gap-1"
    >
      <span class="text-[10px] text-muted-foreground">TA:</span>
      <span
        v-for="(adjustment, adjustmentIndex) in props.armor.adjustments"
        :key="adjustmentIndex"
        data-test="tank-reference-armor-adjustment"
        class="rounded border border-border/70 bg-muted/30 px-1.5 py-0.5 text-[10px] font-medium text-foreground"
      >
        {{ adjustment.raw }}
      </span>
    </div>

    <p
      v-if="props.armor.raw"
      data-test="tank-reference-armor-raw"
      class="text-[10px] text-muted-foreground"
    >
      Raw: {{ armorRawDisplay(props.armor.raw) }}
    </p>

    <ul
      v-if="props.armor.issues.length > 0"
      data-test="tank-reference-armor-issues"
      class="space-y-0.5"
    >
      <li
        v-for="(issue, issueIndex) in props.armor.issues"
        :key="issueIndex"
        data-test="tank-reference-armor-issue"
        class="rounded border-l-2 border-destructive/60 bg-destructive/5 py-0.5 pl-1.5 text-[10px] leading-relaxed text-destructive"
      >
        {{ issue.message }}
      </li>
    </ul>
    <ul
      v-if="props.armor.warnings.length > 0"
      data-test="tank-reference-armor-warnings"
      class="space-y-0.5"
    >
      <li
        v-for="(warning, warningIndex) in props.armor.warnings"
        :key="warningIndex"
        data-test="tank-reference-armor-warning"
        class="rounded border-l-2 border-amber-500/60 bg-amber-500/5 py-0.5 pl-1.5 text-[10px] leading-relaxed text-amber-700 dark:text-amber-400"
      >
        {{ warning }}
      </li>
    </ul>
  </div>
</template>
