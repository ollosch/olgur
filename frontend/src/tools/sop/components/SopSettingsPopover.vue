<script setup lang="ts">
import { computed, defineComponent, h, ref, type PropType } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import { useAnchoredPopover } from '@/composables/useAnchoredPopover'
import { ruleLinkToken } from '@/tools/sop/lib/sopContent'
import type { SopTopicGroup } from '@/tools/sop/types'

const props = withDefaults(
  defineProps<{
    groups: SopTopicGroup[]
    hiddenTopics: string[]
    expandedGroups: ReadonlySet<string>
    anchor?: HTMLElement | null
    moduleId?: string | null
    saving?: boolean
    canPersist?: boolean
  }>(),
  { anchor: null, moduleId: null, saving: false, canPersist: true },
)

const emit = defineEmits<{
  'update:hiddenTopics': [hiddenTopics: string[]]
  toggleGroupExpand: [slug: string]
  save: []
  reset: []
  dismiss: []
}>()

const panel = ref<HTMLElement | null>(null)
const { style } = useAnchoredPopover({
  open: () => true,
  anchor: () => props.anchor,
  panel,
  panelSelector: '[data-sop-settings]',
  width: 288,
  heightEstimate: 384,
  onDismiss: () => emit('dismiss'),
})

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
  <Teleport to="body">
    <div
      ref="panel"
      data-sop-settings
      role="dialog"
      aria-label="Sequence of Play settings"
      class="fixed z-60 overflow-y-auto rounded-md border border-border bg-popover p-3 text-xs text-popover-foreground shadow-md"
      :style="style"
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
        <div class="flex items-center gap-1">
          <button
            v-if="group.topics.length > 0"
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
          <span v-else class="h-5 w-5 shrink-0" aria-hidden="true" />
          <TopicCheckbox
            class="flex-1"
            :group="group.topics.length > 0"
            :slug="group.slug"
            :label="group.label"
            :reference="group.ref"
            :module-id="moduleId"
            :checked="group.topics.length > 0 ? groupAllVisible(group) : isVisible(group.slug)"
            :indeterminate="group.topics.length > 0 ? groupPartiallyHidden(group) : false"
            @toggle="group.topics.length > 0 ? toggleGroup(group) : toggleTopic(group.slug)"
          />
        </div>

        <div
          v-if="group.topics.length > 0 && expandedGroups.has(group.slug)"
          :data-sop-group-topics="group.slug"
          class="ml-10 space-y-1"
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

    <div class="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
      <button
        type="button"
        data-sop-reset
        :disabled="!canPersist"
        :title="canPersist ? undefined : 'Available when signed in and online'"
        class="rounded px-2 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50 disabled:hover:bg-transparent"
        @click="emit('reset')"
      >
        Reset
      </button>
      <button
        type="button"
        data-sop-save
        :disabled="saving || !canPersist"
        :title="canPersist ? undefined : 'Available when signed in and online'"
        class="rounded bg-primary px-2 py-1 font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50 disabled:hover:opacity-100"
        @click="emit('save')"
      >
        {{ saving ? 'Saving…' : 'Save' }}
      </button>
    </div>
    </div>
  </Teleport>
</template>
