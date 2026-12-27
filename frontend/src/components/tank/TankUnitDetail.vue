<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft } from '@lucide/vue'
import RuleContent from '@/components/RuleContent.vue'
import {
  detailGroupsForUnit,
  formatNation,
  prepareAslRuleContent,
} from '@/lib/asl/units'
import type { AslDetailField, AslNormalizedText, AslUnit } from '@/types/asl'

const props = defineProps<{
  unit: AslUnit
}>()

const emit = defineEmits<{
  back: []
}>()

const groups = computed(() => detailGroupsForUnit(props.unit))

function markedTitle(normalized: AslNormalizedText): string | undefined {
  const parts: string[] = []
  if (normalized.overline) parts.push('Overline: cannot fire AP')
  if (normalized.underline) parts.push('Underline: cannot fire HE')
  if (normalized.superscripts.length > 0) {
    parts.push(`Superscripts: ${normalized.superscripts.join(', ')}`)
  }
  return parts.length > 0 ? parts.join('; ') : undefined
}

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
            class="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary"
          >
            {{ formatNation(props.unit.nation) }}
          </span>
          <span
            class="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
          >
            {{ props.unit.kind === 'vehicle' ? 'Vehicle' : 'Ordnance' }}
          </span>
          <span
            v-if="props.unit.type"
            class="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
          >
            {{ props.unit.type }}
          </span>
        </div>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-3 py-2">
      <section
        v-for="group in groups"
        :key="group.id"
        :data-test="`tank-reference-group-${group.id}`"
        class="mb-3 last:mb-0"
      >
        <h4
          class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {{ group.title }}
        </h4>
        <dl class="space-y-1">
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
              <RuleContent
                v-if="field.kind === 'markup'"
                :content="prepareAslRuleContent(field.raw)"
                :module-id="props.unit.moduleId"
                block
                as="div"
                data-test="tank-reference-rule-content"
              />
              <p
                v-else-if="field.kind === 'marked' && field.normalized"
                data-test="tank-reference-marked-value"
                :title="markedTitle(field.normalized)"
                :data-overline="field.normalized.overline ? 'true' : 'false'"
                :data-underline="field.normalized.underline ? 'true' : 'false'"
                :data-superscripts="field.normalized.superscripts.join('|')"
                class="whitespace-pre-wrap"
              >
                <span
                  v-for="(segment, index) in field.normalized.segments"
                  :key="`${index}-${segment.text}`"
                  :class="{
                    'rule-overline': segment.overline,
                    underline: segment.underline,
                    'align-super text-[0.75em]': segment.superscript,
                  }"
                  >{{ segment.text }}</span
                >
              </p>
              <p v-else data-test="tank-reference-text-value" class="whitespace-pre-wrap">
                {{ field.display }}
              </p>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  </div>
</template>
