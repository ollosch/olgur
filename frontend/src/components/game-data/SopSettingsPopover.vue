<script setup lang="ts">
import { computed, defineComponent, h, type PropType } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import { ruleLinkToken } from '@/lib/sopContent'
import type { SopNestedListMode, SopTopicGroup } from '@/types/sop'

const props = withDefaults(
  defineProps<{
    groups: SopTopicGroup[]
    hiddenTopics: string[]
    effectiveNestedListMode: SopNestedListMode
    hasNestedLists: boolean
    expandedGroups: ReadonlySet<string>
    moduleId?: string | null
    saving?: boolean
  }>(),
  { moduleId: null, saving: false },
)

const emit = defineEmits<{
  'update:hiddenTopics': [hiddenTopics: string[]]
  'update:nestedLists': [mode: SopNestedListMode]
  toggleGroupExpand: [slug: string]
  save: []
  reset: []
}>()

const hiddenSet = computed(() => new Set(props.hiddenTopics))

function isVisible(slug: string): boolean {
  return !hiddenSet.value.has(slug)
}

function groupAllVisible(group: SopTopicGroup): boolean {
  return group.topics.every((topic) => isVisible(topic.slug))
}

function groupPartiallyHidden(group: SopTopicGroup): boolean {
  const hiddenCount = group.topics.filter((topic) => !isVisible(topic.slug)).length
  return hiddenCount > 0 && hiddenCount < group.topics.length
}

function emitHidden(next: Set<string>): void {
  emit('update:hiddenTopics', [...next])
}

function toggleTopic(slug: string): void {
  const next = new Set(props.hiddenTopics)
  if (next.has(slug)) next.delete(slug)
  else next.add(slug)
  emitHidden(next)
}

function toggleGroup(group: SopTopicGroup): void {
  if (group.topics.length === 0) {
    toggleTopic(group.slug)
    return
  }

  const next = new Set(props.hiddenTopics)
  const allVisible = groupAllVisible(group)
  for (const topic of group.topics) {
    if (allVisible) next.add(topic.slug)
    else next.delete(topic.slug)
  }
  emitHidden(next)
}

function selectNestedListMode(mode: SopNestedListMode): void {
  emit('update:nestedLists', mode)
}

const nestedListModes: readonly { value: SopNestedListMode; label: string }[] = [
  { value: 'inline', label: 'Inline' },
  { value: 'popup', label: 'Popup' },
]

function nestedListButtonClass(mode: SopNestedListMode): string {
  return mode === props.effectiveNestedListMode
    ? 'bg-primary text-primary-foreground'
    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
}

const TopicCheckbox = defineComponent({
  name: 'SopTopicCheckbox',
  props: {
    slug: { type: String, required: true },
    label: { type: String, required: true },
    reference: { type: String, default: undefined },
    moduleId: { type: String as PropType<string | null>, default: null },
    checked: { type: Boolean, required: true },
    indeterminate: { type: Boolean, default: false },
    group: { type: Boolean, default: false },
  },
  emits: ['toggle'],
  setup(componentProps, { emit: emitTopic }) {
    return () =>
      h('div', { class: 'flex min-w-0 items-center gap-2' }, [
        h('label', { class: 'flex min-w-0 flex-1 cursor-pointer items-center gap-2' }, [
          h('input', {
            type: 'checkbox',
            ...(componentProps.group
              ? { 'data-sop-group-checkbox': componentProps.slug }
              : { 'data-sop-topic-checkbox': componentProps.slug }),
            checked: componentProps.checked,
            indeterminate: componentProps.indeterminate,
            class: 'size-3.5 shrink-0 accent-primary',
            onChange: () => emitTopic('toggle'),
          }),
          h('span', { class: 'truncate' }, componentProps.label),
        ]),
        componentProps.reference
          ? h(RuleContent, {
              content: ruleLinkToken(componentProps.reference),
              moduleId: componentProps.moduleId,
              class: 'shrink-0 text-muted-foreground',
            })
          : null,
      ])
  },
})
</script>

<template>
  <div
    data-sop-settings
    role="dialog"
    aria-label="Sequence of Play settings"
    class="absolute top-full right-0 z-50 mt-1 max-h-96 w-72 overflow-y-auto rounded-md border border-border bg-popover p-3 text-xs text-popover-foreground shadow-md"
  >
    <div v-if="groups.length > 0" data-sop-topics class="space-y-2">
      <p class="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
        Topics
      </p>

      <div
        v-for="group in groups"
        :key="group.slug"
        :data-sop-topic-group="group.slug"
        class="space-y-1"
      >
        <div v-if="group.topics.length > 0" class="flex items-center gap-1">
          <button
            type="button"
            :data-sop-group-expand="group.slug"
            :aria-expanded="expandedGroups.has(group.slug)"
            :aria-label="`${expandedGroups.has(group.slug) ? 'Collapse' : 'Expand'} ${group.label}`"
            class="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
            @click="emit('toggleGroupExpand', group.slug)"
          >
            <svg
              class="h-3 w-3 transition-transform"
              :class="expandedGroups.has(group.slug) ? 'rotate-90' : ''"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
          <TopicCheckbox
            class="flex-1"
            :group="true"
            :slug="group.slug"
            :label="group.label"
            :reference="group.ref"
            :module-id="moduleId"
            :checked="groupAllVisible(group)"
            :indeterminate="groupPartiallyHidden(group)"
            @toggle="toggleGroup(group)"
          />
        </div>

        <TopicCheckbox
          v-else
          :slug="group.slug"
          :label="group.label"
          :reference="group.ref"
          :module-id="moduleId"
          :checked="isVisible(group.slug)"
          @toggle="toggleTopic(group.slug)"
        />

        <div
          v-if="group.topics.length > 0 && expandedGroups.has(group.slug)"
          :data-sop-group-topics="group.slug"
          class="ml-6 space-y-1"
        >
          <TopicCheckbox
            v-for="topic in group.topics"
            :key="topic.slug"
            :slug="topic.slug"
            :label="topic.label"
            :reference="topic.ref"
            :module-id="moduleId"
            :checked="isVisible(topic.slug)"
            @toggle="toggleTopic(topic.slug)"
          />
        </div>
      </div>
    </div>

    <div
      v-if="hasNestedLists"
      data-sop-nested-lists
      class="space-y-2"
      :class="groups.length > 0 ? 'mt-3 border-t border-border pt-3' : ''"
    >
      <p class="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
        Nested lists
      </p>
      <div
        role="group"
        aria-label="Nested list presentation"
        class="inline-flex overflow-hidden rounded-md border border-border"
      >
        <button
          v-for="mode in nestedListModes"
          :key="mode.value"
          type="button"
          :data-sop-nested-mode="mode.value"
          :aria-pressed="effectiveNestedListMode === mode.value"
          class="px-2 py-1 transition-colors"
          :class="nestedListButtonClass(mode.value)"
          @click="selectNestedListMode(mode.value)"
        >
          {{ mode.label }}
        </button>
      </div>
    </div>

    <div class="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
      <button
        type="button"
        data-sop-reset
        class="rounded px-2 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        @click="emit('reset')"
      >
        Reset
      </button>
      <button
        type="button"
        data-sop-save
        :disabled="saving"
        class="rounded bg-primary px-2 py-1 font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        @click="emit('save')"
      >
        {{ saving ? 'Saving…' : 'Save' }}
      </button>
    </div>
  </div>
</template>
