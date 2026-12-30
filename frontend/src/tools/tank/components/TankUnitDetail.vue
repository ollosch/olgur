<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft } from '@lucide/vue'
import RuleContent from '@/components/RuleContent.vue'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import { useContentStore } from '@/stores/content'
import TankAmmoDetail from '@/tools/tank/components/TankAmmoDetail.vue'
import TankArmorDetail from '@/tools/tank/components/TankArmorDetail.vue'
import TankFeatureChips from '@/tools/tank/components/TankFeatureChips.vue'
import TankReferenceQuickActions from '@/tools/tank/components/TankReferenceQuickActions.vue'
import TankUsageStat from '@/tools/tank/components/TankUsageStat.vue'
import {
  detailGroupsForUnit,
  exceptionsForDetailField,
  formatExceptionSubjects,
  formatNation,
  noteRefChipsForUnit,
  prepareAslRuleContent,
} from '@/tools/tank/lib/units'
import { useUnitCounterImages } from '@/tools/tank/lib/useUnitCounterImages'
import type { AslDetailField, AslUnit } from '@/tools/tank/types'

const props = defineProps<{
  unit: AslUnit
}>()

const emit = defineEmits<{
  back: []
}>()

const contentStore = useContentStore()
const canProofread = computed((): boolean => contentStore.canProofread(props.unit.moduleId))
const proofreadEntityId = computed(
  (): string => props.unit.source.game_datum_id ?? props.unit.source.id,
)

const groups = computed(() => detailGroupsForUnit(props.unit))

const {
  frontUrl: counterImageUrl,
  backUrl: backCounterImageUrl,
  frontVisible: showFrontCounter,
  backVisible: showBackCounter,
  anyVisible: showCounters,
  onFrontError,
  onBackError,
} = useUnitCounterImages(() => props.unit)

const noteContent = computed(() => prepareAslRuleContent(props.unit.note))
const hasNote = computed(() => noteContent.value.trim() !== '')
const noteRefChips = computed(() => noteRefChipsForUnit(props.unit))
const exceptionItems = computed(() =>
  props.unit.exceptions
    .map((exception, index) => ({
      key: `exception_${index}`,
      subjects: exception.subjects.join(' '),
      subjectsLabel: formatExceptionSubjects(exception.subjects),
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
      <ProofreadToggle
        v-if="canProofread"
        entity-type="game_datum"
        :entity-id="proofreadEntityId"
      />
      <TankReferenceQuickActions :unit="props.unit" />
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
          @error="onFrontError"
        />
        <img
          v-if="showBackCounter"
          data-test="tank-reference-counter-image-back"
          :src="backCounterImageUrl!"
          :alt="`${props.unit.name} back counter`"
          class="h-12 w-auto shrink-0 object-contain @min-[420px]/tank-reference:h-14"
          @error="onBackError"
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
              <TankArmorDetail
                v-if="field.kind === 'armor' && field.armor"
                :armor="field.armor"
                :unit-name="props.unit.name"
              />
              <TankAmmoDetail
                v-else-if="field.kind === 'ammo' && field.ammo"
                :ammo="field.ammo"
              />
              <TankUsageStat
                v-else-if="field.kind === 'usage' && field.usage"
                :usage="field.usage"
              />
              <TankFeatureChips
                v-else-if="field.kind === 'features' && field.featureChips"
                :chips="field.featureChips"
              />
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
            <span v-if="chip.struck" class="sr-only"> (struck through, negated)</span>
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
            :data-exception-subjects="item.subjects"
            class="rounded border border-border/70 bg-muted/20 px-2 py-1"
          >
            <div
              class="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
            >
              {{ item.subjectsLabel }}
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
