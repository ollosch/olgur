<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useInteractionStore } from '@/stores/interaction'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useContentStore } from '@/stores/content'
import { useRuleLinkTargets } from '@/composables/useRuleLinkTargets'
import RuleContent from '@/components/RuleContent.vue'
import type { IndexEntry } from '@/types/domain'

const interaction = useInteractionStore()
const { popupState: state } = storeToRefs(interaction)
const appSettings = useAppSettingsStore()
const contentStore = useContentStore()
const { readTarget, resolveTarget, unavailableMessage } = useRuleLinkTargets()

const style = computed(() => {
  const base = {
    left: `${state.value.x}px`,
    maxWidth: '320px',
  }
  if (state.value.above) {
    return { ...base, bottom: `${window.innerHeight - state.value.y}px` }
  }
  return { ...base, top: `${state.value.y}px` }
})

function ruleRefContent(ref: string): string {
  return `{{L:${ref}#${ref}}}`
}

function moduleLabel(entry: IndexEntry, entries: IndexEntry[]): string | null {
  const moduleIds = new Set(entries.map((candidate) => candidate.module_id))
  if (moduleIds.size < 2) return null
  return contentStore.moduleById.get(entry.module_id)?.name ?? entry.module_id
}

function showUnavailable(target: NonNullable<ReturnType<typeof readTarget>>): void {
  state.value = {
    ...state.value,
    visible: true,
    content: { type: 'message', message: unavailableMessage(target) },
  }
}

/** The popup is open, so its own links resolve before closing and navigating. */
function onClick(e: MouseEvent): void {
  const target = readTarget(e.target)
  if (!target) return
  e.preventDefault()
  if (target.disabled) {
    showUnavailable(target)
    return
  }

  const resolution = resolveTarget(target)
  if (!resolution) {
    showUnavailable(target)
    return
  }

  if (resolution.kind === 'rule') interaction.navigateRule(resolution.rule)
  else interaction.navigateRange(resolution.from, resolution.to)
}

function openRange(): void {
  const content = state.value.content
  if (content?.type !== 'range') return
  const from = content.rules[0]
  const to = content.rules[content.rules.length - 1]
  if (from && to) interaction.navigateRange(from, to)
}

</script>

<template>
  <Teleport to="body">
    <Transition name="popup">
      <div
        v-if="state.visible && state.content"
        data-popup-overlay
        class="fixed z-60 rounded-md border-2 border-muted-foreground border border-border bg-popover text-popover-foreground shadow-md p-3 text-xs pointer-events-auto overflow-y-auto"
        :style="{ ...style, maxHeight: '60vh' }"
        @click="onClick"
      >
        <!-- Rule popup -->
        <template v-if="state.content.type === 'rule'">
          <div class="flex items-baseline justify-between gap-2 mb-0.5">
            <p class="font-mono text-primary font-bold">{{ state.content.rule.number }}</p>
            <button
              type="button"
              class="text-[10px] text-primary underline decoration-dotted hover:text-primary/80 transition-colors shrink-0"
              @click.stop="interaction.navigateRule(state.content.rule)"
            >
              Open
            </button>
          </div>
          <RuleContent
            as="p"
            class="font-semibold text-foreground mb-1"
            :content="state.content.rule.title"
            :module-id="state.content.rule.module_id"
          />
          <RuleContent
            v-if="state.content.rule.content"
            as="p"
            block
            class="text-foreground/70 leading-relaxed whitespace-pre-wrap"
            :acronym-popups="appSettings.acronymPopups"
            :content="state.content.rule.content"
            :module-id="state.content.rule.module_id"
          />
        </template>

        <!-- Range popup -->
        <template v-else-if="state.content.type === 'range'">
          <div class="flex items-baseline justify-between gap-2 mb-2">
            <p class="font-mono text-primary font-bold">
              {{ state.content.rules[0]?.number }} –
              {{ state.content.rules[state.content.rules.length - 1]?.number }}
            </p>
            <button
              type="button"
              class="text-[10px] text-primary underline decoration-dotted hover:text-primary/80 transition-colors shrink-0"
              @click.stop="openRange"
            >
              Open range
            </button>
          </div>
          <div
            v-for="(rule, i) in state.content.rules"
            :key="rule.id"
            :class="i > 0 ? 'mt-3 pt-3 border-t border-border/40' : ''"
          >
            <p class="font-semibold text-foreground mb-1">
              <span class="font-mono text-primary mr-1.5">{{ rule.number }}</span>
              <RuleContent :content="rule.title" :module-id="rule.module_id" />
            </p>
            <RuleContent
              v-if="rule.content"
              as="p"
              block
              class="text-foreground/70 leading-relaxed whitespace-pre-wrap"
              :acronym-popups="appSettings.acronymPopups"
              :content="rule.content"
              :module-id="rule.module_id"
            />
          </div>
        </template>

        <!-- Acronym popup -->
        <template v-else-if="state.content.type === 'acronym'">
          <div
            v-for="(entry, i) in state.content.entries"
            :key="entry.id"
            :class="i > 0 ? 'mt-3 pt-3 border-t border-border/40' : ''"
          >
            <div class="flex items-baseline gap-1.5 mb-1">
              <p class="font-semibold text-foreground">{{ entry.term }}</p>
              <span
                v-if="moduleLabel(entry, state.content.entries)"
                class="shrink-0 rounded bg-muted px-1 py-0.5 text-[10px] font-normal text-muted-foreground"
              >
                {{ moduleLabel(entry, state.content.entries) }}
              </span>
            </div>
            <RuleContent
              v-if="entry.definition"
              as="div"
              block
              class="text-foreground/70 leading-relaxed mb-2"
              :acronym-popups="appSettings.acronymPopups"
              :content="entry.definition"
              :module-id="entry.module_id"
            />
            <p v-if="entry.relations?.rule_refs?.length" class="text-foreground/60 mb-1">
              <span class="font-medium text-foreground/80">See rules: </span>
              <template v-for="(ref, refIndex) in entry.relations.rule_refs" :key="ref">
                <RuleContent :content="ruleRefContent(ref)" :module-id="entry.module_id" /><span
                  v-if="refIndex < (entry.relations.rule_refs?.length ?? 0) - 1"
                  >,
                </span>
              </template>
            </p>
            <p v-if="entry.relations?.see_also?.length" class="text-foreground/60">
              <span class="font-medium text-foreground/80">See also: </span>
              {{ entry.relations.see_also.join(', ') }}
            </p>
          </div>
        </template>

        <!-- Unavailable / missing-target message popup -->
        <template v-else-if="state.content.type === 'message'">
          <p class="text-foreground/80 leading-relaxed">{{ state.content.message }}</p>
        </template>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.popup-enter-active,
.popup-leave-active {
  transition:
    opacity 0.1s ease,
    transform 0.1s ease;
}
.popup-enter-from,
.popup-leave-to {
  opacity: 0;
  transform: translateY(v-bind("state.above ? '4px' : '-4px'"));
}
</style>
