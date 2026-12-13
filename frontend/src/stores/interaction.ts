import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Rule, IndexEntry } from '@/types/domain'
import type { RuleLinkModifiers } from '@/lib/renderContent'
import { parseRuleRange } from '@/lib/ruleReferences'

export type PopupContent =
  | { type: 'rule'; rule: Rule }
  | { type: 'range'; rules: Rule[] }
  | { type: 'acronym'; entries: IndexEntry[] }

interface PopupState {
  visible: boolean
  content: PopupContent | null
  x: number
  y: number
  above: boolean
}

type RuleResolver = (number: string, opts?: RuleLinkModifiers) => Rule | null
type RuleRangeResolver = (
  range: string,
  opts?: RuleLinkModifiers,
) => { from: Rule; to: Rule } | null

/**
 * Owns all shared popup state that was previously scattered as module-level
 * globals. Non-reactive handles (timers, registered
 * callbacks) are kept as private closure variables — not returned — so they
 * are encapsulated but persist for the lifetime of the store.
 */
export const useInteractionStore = defineStore('interaction', () => {
  const popupState = ref<PopupState>({ visible: false, content: null, x: 0, y: 0, above: false })

  // Non-reactive private closure state (not exposed on the store object)
  let hideTimer: ReturnType<typeof setTimeout> | null = null
  let showTimer: ReturnType<typeof setTimeout> | null = null

  // Navigation callbacks registered once by SystemView
  let navigateHandler: ((rule: Rule) => void) | null = null
  let navigateRangeHandler: ((fromRule: Rule, toRule: Rule) => void) | null = null
  let resolveRuleRef: RuleResolver | null = null
  let resolveRuleRangeRef: RuleRangeResolver | null = null
  let indexEntriesMapRef: (() => Map<string, IndexEntry[]>) | null = null

  function hide(): void {
    if (showTimer) {
      clearTimeout(showTimer)
      showTimer = null
    }
    if (hideTimer) {
      clearTimeout(hideTimer)
      hideTimer = null
    }
    hideTimer = setTimeout(() => {
      popupState.value.visible = false
      hideTimer = null
    }, 300)
  }

  function keepOpen(): void {
    if (hideTimer) {
      clearTimeout(hideTimer)
      hideTimer = null
    }
  }

  function registerNavigate(
    fn: (rule: Rule) => void,
    resolveRule: RuleResolver,
    indexEntriesMapGetter?: () => Map<string, IndexEntry[]>,
    navigateRange?: (fromRule: Rule, toRule: Rule) => void,
    resolveRange?: RuleRangeResolver,
  ): void {
    navigateHandler = fn
    resolveRuleRef = resolveRule
    if (indexEntriesMapGetter) indexEntriesMapRef = indexEntriesMapGetter
    if (navigateRange) navigateRangeHandler = navigateRange
    if (resolveRange) resolveRuleRangeRef = resolveRange
  }

  function navigateToNumber(number: string, opts?: RuleLinkModifiers): void {
    const rule = resolveRuleRef?.(number, opts)
    if (rule) {
      popupState.value.visible = false
      navigateHandler?.(rule)
    }
  }

  /**
   * Navigate to a rule range given a range string like "B.28.5-B.28.5.3".
   * The separator is the first "-" in the string.
   */
  function navigateToRange(rangeString: string, opts?: RuleLinkModifiers): void {
    const range = parseRuleRange(rangeString)
    if (!range) {
      navigateToNumber(rangeString, opts)
      return
    }

    const endpoints = resolveRuleRangeRef
      ? resolveRuleRangeRef(rangeString, opts)
      : (() => {
          const fromRule = resolveRuleRef?.(range.from, opts) ?? null
          const toRule = resolveRuleRef?.(range.to, opts) ?? null
          return fromRule && toRule && fromRule.module_id === toRule.module_id
            ? { from: fromRule, to: toRule }
            : null
        })()
    if (!endpoints) return

    popupState.value.visible = false
    navigateRangeHandler?.(endpoints.from, endpoints.to)
  }

  function getIndexEntriesMap(): Map<string, IndexEntry[]> {
    return indexEntriesMapRef?.() ?? new Map<string, IndexEntry[]>()
  }

  return {
    popupState,
    hide,
    keepOpen,
    registerNavigate,
    navigateToNumber,
    navigateToRange,
    getIndexEntriesMap,
  }
})
