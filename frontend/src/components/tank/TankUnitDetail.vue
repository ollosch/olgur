<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft } from '@lucide/vue'
import RuleContent from '@/components/RuleContent.vue'
import { mediaImageContextFor, mediaImageUrl } from '@/lib/renderContent'
import {
  detailGroupsForUnit,
  exceptionsForDetailField,
  formatExceptionFields,
  formatNation,
  noteRefChipsForUnit,
  prepareAslRuleContent,
} from '@/lib/asl/units'
import { useSystemStore } from '@/stores/system'
import type { AslDetailField, AslUnit } from '@/types/asl'

const props = defineProps<{
  unit: AslUnit
}>()

const emit = defineEmits<{
  back: []
}>()

const systemStore = useSystemStore()
const groups = computed(() => detailGroupsForUnit(props.unit))

const imageContext = computed(() =>
  mediaImageContextFor(
    systemStore.currentSystem?.slug,
    systemStore.modules,
    props.unit.moduleId,
  ),
)

const counterImageUrl = computed(() => {
  const filename = props.unit.counterImage
  if (!filename) return null
  return mediaImageUrl(imageContext.value, 'units', filename)
})

const backCounterImageUrl = computed(() => {
  const frontFilename = props.unit.counterImage
  if (!frontFilename) return null
  const slug = props.unit.slug.trim()
  const stem = frontFilename.replace(/\.[^./\\]+$/, '')
  const backFilename = `${slug || stem}_back.png`
  return mediaImageUrl(imageContext.value, 'units', backFilename)
})

const frontCounterFailed = ref(false)
const backCounterFailed = ref(false)

watch(
  () => [props.unit.id, props.unit.counterImage, props.unit.slug] as const,
  () => {
    frontCounterFailed.value = false
    backCounterFailed.value = false
  },
)

const showFrontCounter = computed(
  () => counterImageUrl.value !== null && !frontCounterFailed.value,
)
const showBackCounter = computed(
  () => backCounterImageUrl.value !== null && !backCounterFailed.value,
)
const showCounters = computed(() => showFrontCounter.value || showBackCounter.value)

function onFrontCounterError(): void {
  frontCounterFailed.value = true
}

function onBackCounterError(): void {
  backCounterFailed.value = true
}

const noteContent = computed(() => prepareAslRuleContent(props.unit.note))
const hasNote = computed(() => noteContent.value.trim() !== '')
const noteRefChips = computed(() => noteRefChipsForUnit(props.unit))
const exceptionItems = computed(() =>
  props.unit.exceptions
    .map((exception, index) => ({
      key: `exception_${index}`,
      fields: exception.fields.join(' '),
      fieldsLabel: formatExceptionFields(exception.fields),
      content: prepareAslRuleContent(exception.text),
    }))
    .filter((item) => item.content.trim() !== ''),
)

function fieldClasses(field: AslDetailField): string {
  if (field.kind === 'markup') {
    return 'min-w-0 flex-1 break-words text-xs leading-relaxed text-foreground [&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0'
  }
  return 'min-w-0 flex-1 break-words text-xs text-foreground'
}

function armorCellClasses(state: string): string {
  if (state === 'unarmored') {
    return 'border-dashed bg-muted/30 text-muted-foreground'
  }
  if (state === 'partial-unarmored') {
    return 'border-dashed border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-400'
  }
  if (state === 'unsupported') {
    return 'border-dashed border-destructive/50 bg-destructive/10 text-destructive'
  }
  return 'border-border bg-primary/10 text-foreground'
}

function armorRawDisplay(raw: { af: string; ta: string }): string {
  const parts = [raw.af.trim(), raw.ta.trim()].filter((part) => part !== '')
  return parts.length > 0 ? parts.join(' / ') : 'not listed'
}
</script>

<template>
  <div data-test="tank-reference-detail" class="flex min-h-0 flex-1 flex-col">
    <div
      class="flex shrink-0 items-start gap-2 border-b border-border/70 px-3 py-2"
    >
      <button
        type="button"
        data-test="tank-reference-back"
        aria-label="Back to unit list"
        class="inline-flex h-8 shrink-0 items-center gap-1 rounded px-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground @min-[560px]/tank-reference:hidden"
        @click="emit('back')"
      >
        <ArrowLeft class="h-3.5 w-3.5" />
        Back
      </button>
      <div class="min-w-0 flex-1">
        <h3
          data-test="tank-reference-detail-name"
          class="break-words text-sm font-semibold leading-tight text-foreground"
        >
          {{ props.unit.name }}
        </h3>
        <div class="mt-1 flex flex-wrap items-center gap-1">
          <span
            v-if="props.unit.nation"
            data-test="tank-reference-detail-nation"
            class="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary"
          >
            {{ formatNation(props.unit.nation) }}
          </span>
          <span
            data-test="tank-reference-detail-kind"
            class="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
          >
            {{ props.unit.kind === 'vehicle' ? 'Vehicle' : 'Ordnance' }}
          </span>
          <span
            v-if="props.unit.type"
            data-test="tank-reference-detail-type"
            class="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
          >
            {{ props.unit.type }}
          </span>
        </div>
      </div>
      <div
        v-if="showCounters"
        data-test="tank-reference-counters"
        class="flex shrink-0 items-start gap-1"
      >
        <img
          v-if="showFrontCounter"
          data-test="tank-reference-counter-image"
          :src="counterImageUrl!"
          :alt="`${props.unit.name} counter`"
          class="h-12 w-auto shrink-0 object-contain @min-[420px]/tank-reference:h-14"
          @error="onFrontCounterError"
        />
        <img
          v-if="showBackCounter"
          data-test="tank-reference-counter-image-back"
          :src="backCounterImageUrl!"
          :alt="`${props.unit.name} back counter`"
          class="h-12 w-auto shrink-0 object-contain @min-[420px]/tank-reference:h-14"
          @error="onBackCounterError"
        />
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-3 py-2">
      <component
        :is="group.collapsedByDefault ? 'details' : 'section'"
        v-for="group in groups"
        :key="group.id"
        :data-test="`tank-reference-group-${group.id}`"
        :class="
          group.collapsedByDefault
            ? 'mb-3 rounded border border-border/70 bg-muted/20 last:mb-0'
            : 'mb-3 last:mb-0'
        "
      >
        <summary
          v-if="group.collapsedByDefault"
          class="flex min-h-8 cursor-pointer items-center px-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
        >
          {{ group.title }}
        </summary>
        <h4
          v-else
          class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {{ group.title }}
        </h4>
        <dl :class="group.collapsedByDefault ? 'space-y-1 px-2 pb-2' : 'space-y-1'">
          <div
            v-for="field in group.fields"
            :key="field.key"
            data-test="tank-reference-field"
            :data-field-key="field.key"
            class="flex items-baseline gap-2"
          >
            <dt class="w-24 shrink-0 break-words text-[10px] text-muted-foreground">
              {{ field.label }}
            </dt>
            <dd :class="fieldClasses(field)">
              <div
                v-if="field.kind === 'armor' && field.armor"
                data-test="tank-reference-armor"
                class="space-y-1.5"
              >
                <div class="flex flex-wrap items-center gap-1.5">
                  <span
                    data-test="tank-reference-armor-status"
                    :data-armor-status="field.armor.status"
                    class="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                    :class="
                      field.armor.status === 'unsupported'
                        ? 'bg-destructive/10 text-destructive'
                        : field.armor.status === 'unarmored'
                          ? 'border border-dashed border-border bg-muted/30 text-muted-foreground'
                          : field.armor.status === 'partial'
                            ? 'border border-dashed border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                            : 'bg-primary/15 text-primary'
                    "
                  >
                    {{ field.armor.statusLabel }}
                  </span>
                  <span
                    v-if="field.armor.partialSummary"
                    data-test="tank-reference-armor-partial"
                    class="text-[10px] text-muted-foreground"
                  >
                    {{ field.armor.partialSummary }}
                  </span>
                </div>

                <table
                  data-test="tank-reference-armor-grid"
                  class="w-full max-w-[16rem] border-separate border-spacing-1 text-center text-[11px]"
                  :aria-label="`Armor factors for ${props.unit.name}`"
                >
                  <thead>
                    <tr>
                      <th scope="col" class="sr-only">Aspect</th>
                      <th
                        v-for="column in field.armor.columns"
                        :key="column.facing"
                        scope="col"
                        class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                      >
                        {{ column.label }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in field.armor.rows" :key="row.aspect">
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
                  v-if="field.armor.adjustments.length > 0"
                  class="flex flex-wrap items-center gap-1"
                >
                  <span class="text-[10px] text-muted-foreground">TA:</span>
                  <span
                    v-for="(adjustment, adjustmentIndex) in field.armor.adjustments"
                    :key="adjustmentIndex"
                    data-test="tank-reference-armor-adjustment"
                    class="rounded border border-border/70 bg-muted/30 px-1.5 py-0.5 text-[10px] font-medium text-foreground"
                  >
                    {{ adjustment.raw }}
                  </span>
                </div>

                <p
                  v-if="field.armor.raw"
                  data-test="tank-reference-armor-raw"
                  class="text-[10px] text-muted-foreground"
                >
                  Raw: {{ armorRawDisplay(field.armor.raw) }}
                </p>

                <ul
                  v-if="field.armor.issues.length > 0"
                  data-test="tank-reference-armor-issues"
                  class="space-y-0.5"
                >
                  <li
                    v-for="(issue, issueIndex) in field.armor.issues"
                    :key="issueIndex"
                    data-test="tank-reference-armor-issue"
                    class="rounded border-l-2 border-destructive/60 bg-destructive/5 py-0.5 pl-1.5 text-[10px] leading-relaxed text-destructive"
                  >
                    {{ issue.message }}
                  </li>
                </ul>
                <ul
                  v-if="field.armor.warnings.length > 0"
                  data-test="tank-reference-armor-warnings"
                  class="space-y-0.5"
                >
                  <li
                    v-for="(warning, warningIndex) in field.armor.warnings"
                    :key="warningIndex"
                    data-test="tank-reference-armor-warning"
                    class="rounded border-l-2 border-amber-500/60 bg-amber-500/5 py-0.5 pl-1.5 text-[10px] leading-relaxed text-amber-700 dark:text-amber-400"
                  >
                    {{ warning }}
                  </li>
                </ul>
              </div>
              <div
                v-else-if="field.kind === 'ammo' && field.ammo"
                data-test="tank-reference-ammo"
                class="space-y-1.5"
              >
                <div
                  v-for="(entry, entryIndex) in field.ammo"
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
              <div
                v-else-if="field.kind === 'usage' && field.usage"
                data-test="tank-reference-usage"
                :data-usage-code="field.usage.code"
                class="inline-flex flex-wrap items-baseline gap-x-1 rounded border border-border/70 bg-muted/20 px-2 py-1"
              >
                <span
                  data-test="tank-reference-usage-code"
                  class="text-[11px] font-semibold text-foreground"
                >{{ field.usage.code }}</span>
                <span
                  data-test="tank-reference-usage-value"
                  class="text-sm font-bold tabular-nums text-foreground"
                >{{ ' ' }}{{ field.usage.usageDisplay }}</span>
                <span
                  v-if="field.usage.availabilityLabel"
                  data-test="tank-reference-usage-availability"
                  class="text-[11px] text-muted-foreground"
                >{{ ' ' }}{{ field.usage.availabilityLabel }}</span>
                <span
                  v-for="(unknown, unknownIndex) in field.usage.unknownTokens"
                  :key="unknownIndex"
                  data-test="tank-reference-usage-unknown"
                  class="rounded border border-dashed border-border/70 px-1 py-0.5 text-[10px] italic text-muted-foreground"
                >{{ ' ' }}unparsed: {{ unknown }}</span>
              </div>
              <div
                v-else-if="field.kind === 'features' && field.featureChips"
                data-test="tank-reference-features"
                role="list"
                class="flex flex-wrap items-center gap-1"
              >
                <span
                  v-for="chip in field.featureChips"
                  :key="chip.key"
                  role="listitem"
                  data-test="tank-reference-feature-chip"
                  :data-feature-kind="chip.kind"
                  class="inline-flex min-h-6 items-center rounded border px-1.5 py-0.5 text-[10px] font-medium"
                  :class="
                    chip.kind === 'unknown'
                      ? 'border-dashed border-border/70 bg-muted/20 italic text-muted-foreground'
                      : chip.kind === 'rule-token'
                        ? 'border-primary/30 bg-primary/10 text-primary'
                        : 'border-border/70 bg-muted/30 text-foreground'
                  "
                >
                  {{ chip.label }}
                </span>
              </div>
              <RuleContent
                v-else-if="field.kind === 'markup'"
                :content="prepareAslRuleContent(field.raw)"
                :module-id="props.unit.moduleId"
                block
                as="div"
                data-test="tank-reference-rule-content"
              />
              <p v-else-if="field.kind === 'text'" data-test="tank-reference-text-value" class="whitespace-pre-wrap">
                {{ field.display }}
              </p>
              <div
                v-for="(exception, exceptionIndex) in exceptionsForDetailField(
                  props.unit,
                  field.key,
                )"
                :key="exceptionIndex"
                data-test="tank-reference-field-exception"
                class="mt-1 rounded border-l-2 border-amber-500/70 bg-amber-500/5 py-1 pl-2 text-[11px] leading-relaxed"
              >
                <span class="font-semibold text-amber-700 dark:text-amber-400">Exception</span>
                <RuleContent
                  :content="prepareAslRuleContent(exception.text)"
                  :module-id="props.unit.moduleId"
                  block
                  as="div"
                  data-test="tank-reference-rule-content"
                />
              </div>
            </dd>
          </div>
        </dl>
      </component>

      <section
        v-if="hasNote"
        data-test="tank-reference-group-note"
        class="mb-3 last:mb-0"
      >
        <h4
          class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          Unit Note
        </h4>
        <RuleContent
          :content="noteContent"
          :module-id="props.unit.moduleId"
          block
          as="div"
          data-test="tank-reference-rule-content"
          class="break-words text-xs leading-relaxed text-foreground [&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0"
        />
      </section>

      <section
        v-if="noteRefChips.length > 0"
        data-test="tank-reference-group-note-refs"
        class="mb-3 last:mb-0"
      >
        <h4
          class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          Note References
        </h4>
        <div class="flex flex-wrap items-center gap-1" role="list">
          <span
            v-for="(chip, chipIndex) in noteRefChips"
            :key="chipIndex"
            role="listitem"
            data-test="tank-reference-note-ref"
            :data-note-rule="chip.rule ?? undefined"
            :data-note-letter="chip.letter ?? undefined"
            :data-dagger="chip.dagger ? 'true' : 'false'"
            :data-struck="chip.struck ? 'true' : 'false'"
            :aria-label="chip.accessibleLabel"
            class="inline-flex min-h-8 items-center gap-0.5 rounded-full border border-border bg-muted/40 px-2 text-[11px] font-medium text-foreground [&_a]:inline-flex [&_a]:min-h-8 [&_a]:items-center"
            :class="chip.struck ? 'line-through decoration-2' : ''"
          >
            <RuleContent
              v-if="chip.link"
              :content="chip.link"
              :module-id="props.unit.moduleId"
              data-test="tank-reference-rule-content"
            />
            <span v-else data-test="tank-reference-note-ref-label">{{ chip.label }}</span>
            <sup
              v-if="chip.superscripts.length > 0"
              data-test="tank-reference-note-ref-super"
              class="text-[9px] text-muted-foreground"
            >
              {{ chip.superscripts.join(', ') }}
            </sup>
            <span v-if="chip.dagger" class="sr-only"> (dagger)</span>
            <span v-if="chip.struck" class="sr-only"> (struck)</span>
          </span>
        </div>
      </section>

      <section
        v-if="exceptionItems.length > 0"
        data-test="tank-reference-group-exceptions"
        class="mb-3 last:mb-0"
      >
        <h4
          class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          Exceptions
        </h4>
        <div class="space-y-1">
          <div
            v-for="item in exceptionItems"
            :key="item.key"
            data-test="tank-reference-exception"
            :data-exception-fields="item.fields"
            class="rounded border border-border/70 bg-muted/20 px-2 py-1"
          >
            <div
              class="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
            >
              {{ item.fieldsLabel }}
            </div>
            <RuleContent
              :content="item.content"
              :module-id="props.unit.moduleId"
              block
              as="div"
              data-test="tank-reference-rule-content"
              class="break-words text-xs leading-relaxed text-foreground [&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0"
            />
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
