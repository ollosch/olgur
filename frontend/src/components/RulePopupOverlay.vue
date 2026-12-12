<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useInteractionStore } from '@/stores/interaction'
import { renderContent } from '@/lib/renderContent'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useContentStore } from '@/stores/content'
import type { IndexEntry } from '@/types/domain'

const interaction = useInteractionStore()
const { popupState: state } = storeToRefs(interaction)
const appSettings = useAppSettingsStore()
const contentStore = useContentStore()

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

function linkModifiers(el: HTMLElement) {
  return {
    moduleSlug: el.dataset['ruleModule'] ?? undefined,
    moduleId: el.closest<HTMLElement>('[data-rule-context]')?.dataset['ruleContext'] ?? undefined,
  }
}

function renderRuleRef(ref: string, moduleId: string): string {
  return renderContent(`{{L:${ref}#${ref}}}`, {
    ruleLinkState: contentStore.ruleReferenceState,
    ruleContext: moduleId,
  })
}

function renderDefinition(entry: IndexEntry): string {
  return renderContent(entry.definition, {
    acronymPopups: appSettings.acronymPopups,
    block: true,
    ruleLinkState: contentStore.ruleReferenceState,
    ruleContext: entry.module_id,
  })
}

function moduleLabel(entry: IndexEntry, entries: IndexEntry[]): string | null {
  const moduleIds = new Set(entries.map((candidate) => candidate.module_id))
  if (moduleIds.size < 2) return null
  return contentStore.moduleById.get(entry.module_id)?.name ?? entry.module_id
}

function onClick(e: MouseEvent) {
  const rangeAnchor = (e.target as HTMLElement).closest<HTMLElement>('[data-rule-range]')
  if (rangeAnchor) {
    e.preventDefault()
    if (rangeAnchor.dataset['ruleDisabled'] !== undefined) return
    interaction.navigateToRange(rangeAnchor.dataset['ruleRange'] ?? '', linkModifiers(rangeAnchor))
    return
  }
  const anchor = (e.target as HTMLElement).closest<HTMLElement>('[data-rule-number]')
  if (!anchor) return
  e.preventDefault()
  if (anchor.dataset['ruleDisabled'] !== undefined) return
  interaction.navigateToNumber(anchor.dataset['ruleNumber'] ?? '', linkModifiers(anchor))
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
              @click.stop="
                interaction.navigateToNumber(state.content.rule.number, {
                  moduleId: state.content.rule.module_id,
                })
              "
            >
              Open
            </button>
          </div>
          <!-- eslint-disable-next-line vue/no-v-html -->
          <p
            class="font-semibold text-foreground mb-1"
            :data-rule-context="state.content.rule.module_id"
            v-html="
              renderContent(state.content.rule.title, {
                ruleLinkState: contentStore.ruleReferenceState,
                ruleContext: state.content.rule.module_id,
              })
            "
          />
          <!-- eslint-disable-next-line vue/no-v-html -->
          <p
            v-if="state.content.rule.content"
            class="text-foreground/70 leading-relaxed whitespace-pre-wrap"
            :data-rule-context="state.content.rule.module_id"
            v-html="
              renderContent(state.content.rule.content, {
                acronymPopups: appSettings.acronymPopups,
                block: true,
                ruleLinkState: contentStore.ruleReferenceState,
                ruleContext: state.content.rule.module_id,
              })
            "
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
              @click.stop="
                interaction.navigateToRange(
                  `${state.content.rules[0]?.number}-${state.content.rules[state.content.rules.length - 1]?.number}`,
                  { moduleId: state.content.rules[0]?.module_id },
                )
              "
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
              <!-- eslint-disable-next-line vue/no-v-html -->
              <span
                :data-rule-context="rule.module_id"
                v-html="
                  renderContent(rule.title, {
                    ruleLinkState: contentStore.ruleReferenceState,
                    ruleContext: rule.module_id,
                  })
                "
              />
            </p>
            <!-- eslint-disable-next-line vue/no-v-html -->
            <p
              v-if="rule.content"
              class="text-foreground/70 leading-relaxed whitespace-pre-wrap"
              :data-rule-context="rule.module_id"
              v-html="
                renderContent(rule.content, {
                  acronymPopups: appSettings.acronymPopups,
                  block: true,
                  ruleLinkState: contentStore.ruleReferenceState,
                  ruleContext: rule.module_id,
                })
              "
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
            <!-- eslint-disable-next-line vue/no-v-html -->
            <div
              v-if="entry.definition"
              class="text-foreground/70 leading-relaxed mb-2"
              :data-rule-context="entry.module_id"
              v-html="renderDefinition(entry)"
            />
            <p
              v-if="entry.relations?.rule_refs?.length"
              class="text-foreground/60 mb-1"
              :data-rule-context="entry.module_id"
            >
              <span class="font-medium text-foreground/80">See rules: </span>
              <template v-for="(ref, refIndex) in entry.relations.rule_refs" :key="ref">
                <!-- eslint-disable-next-line vue/no-v-html -->
                <span v-html="renderRuleRef(ref, entry.module_id)" /><span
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
        <!-- Annotation popup -->
        <template v-else-if="state.content.type === 'annotation'">
          <!-- eslint-disable-next-line vue/no-v-html -->
          <p
            class="text-foreground/80 leading-relaxed"
            v-html="renderContent(state.content.text)"
          />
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
