import { onMounted, onUnmounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useInteractionStore, type RuleLinkNavigation } from '@/stores/interaction'
import { useContentStore } from '@/stores/content'
import { useRuleLinkTargets } from '@/composables/useRuleLinkTargets'
import type { Rule, IndexEntry } from '@/types/domain'

/** The reader's Rule-link navigation outcome plus the acronym Index lookup. */
export interface RuleDelegationOptions extends RuleLinkNavigation {
  getIndexEntriesMap?: () => Map<string, IndexEntry[]>
}

/**
 * Attaches a single document-level mouseover listener.
 * - [data-rule-number]  → rule popup on hover, navigate on click
 * - [data-rule-range]   → range popup on hover, navigate to range on click
 * - [data-acronym-term] → acronym popup on hover
 * - Inside popup overlay → keep open
 * - Anything else       → hide
 *
 * Zero per-link Vue listeners. No container-boundary issues.
 *
 * Link elements and their Module context are read through the shared
 * `useRuleLinkTargets` interface, which is also what the popup and search use.
 * This composable owns the one navigation registration: reader clicks and
 * popup clicks both go through the same outcome, and the reader's duration
 * bounds the registration.
 */
export function useRuleDelegation(options: RuleDelegationOptions): void {
  const interactionStore = useInteractionStore()
  const { popupState: state } = storeToRefs(interactionStore)
  const appSettings = useAppSettingsStore()
  const contentStore = useContentStore()
  const { readTarget, resolveTarget } = useRuleLinkTargets()
  let showTimer: ReturnType<typeof setTimeout> | null = null
  let activeEl: HTMLElement | null = null

  const disposeNavigation = interactionStore.registerNavigation(options)

  function clearShowTimer(): void {
    if (showTimer) {
      clearTimeout(showTimer)
      showTimer = null
    }
  }

  function popupX(rect: DOMRect): number {
    const maxW = 320
    const margin = 16
    let left = rect.left
    if (left + maxW > window.innerWidth - margin) {
      left = Math.max(8, window.innerWidth - maxW - margin)
    }
    return left
  }

  /** Estimated popup height used to decide whether to render above or below. */
  const POPUP_HEIGHT_ESTIMATE = 260

  function popupY(rect: DOMRect): { y: number; above: boolean } {
    const above = rect.bottom + POPUP_HEIGHT_ESTIMATE > window.innerHeight
    return { y: above ? rect.top - 6 : rect.bottom + 6, above }
  }

  /** Every Rule between the endpoints in the Module's depth-first order. */
  function rangePopupRules(from: Rule, to: Rule): Rule[] {
    const flattened = contentStore.flattenedRulesByModule.get(from.module_id) ?? []
    const fromIdx = flattened.findIndex((candidate) => candidate.id === from.id)
    const toIdx = flattened.findIndex((candidate) => candidate.id === to.id)
    return fromIdx !== -1 && toIdx >= fromIdx ? flattened.slice(fromIdx, toIdx + 1) : [from, to]
  }

  function onDocMouseOver(e: MouseEvent) {
    if (!window.matchMedia('(hover: hover)').matches) return
    if (!(e.target instanceof HTMLElement)) return

    // Inside the popup — keep it open and do nothing else
    if (e.target.closest('[data-popup-overlay]')) {
      interactionStore.keepOpen()
      return
    }

    const target = readTarget(e.target)
    const acronym = target ? null : e.target.closest<HTMLElement>('[data-acronym-term]')
    const trigger = target?.element ?? acronym

    if (!trigger) {
      clearShowTimer()
      activeEl = null
      interactionStore.hide()
      return
    }

    // Broken or unreadable targets must not respond to hover.
    if (target?.disabled) {
      clearShowTimer()
      activeEl = null
      interactionStore.hide()
      return
    }

    // Trigger found — cancel any pending hide before doing anything else
    interactionStore.keepOpen()

    if (trigger === activeEl) return // still on same trigger

    activeEl = trigger
    clearShowTimer()

    const rect = trigger.getBoundingClientRect()

    if (target) {
      showTimer = setTimeout(() => {
        showTimer = null
        const resolution = resolveTarget(target)
        if (!resolution) return
        const { y, above } = popupY(rect)
        state.value =
          resolution.kind === 'rule'
            ? {
                visible: true,
                content: { type: 'rule', rule: resolution.rule },
                x: popupX(rect),
                y,
                above,
              }
            : {
                visible: true,
                content: {
                  type: 'range',
                  rules: rangePopupRules(resolution.from, resolution.to),
                },
                x: popupX(rect),
                y,
                above,
              }
      }, 150)
      return
    }

    if (!acronym || !appSettings.acronymPopups) return
    const term = acronym.dataset['acronymTerm'] ?? ''
    showTimer = setTimeout(() => {
      showTimer = null
      const entries = options.getIndexEntriesMap?.().get(term)
      if (entries && entries.length > 0) {
        const { y, above } = popupY(rect)
        state.value = {
          visible: true,
          content: { type: 'acronym', entries },
          x: popupX(rect),
          y,
          above,
        }
      }
    }, 150)
  }

  function onDocClickCapture(e: MouseEvent) {
    const target = readTarget(e.target)
    if (!target?.disabled) return

    e.preventDefault()
    e.stopPropagation()
    interactionStore.hide()
  }

  function onDocClick(e: MouseEvent) {
    const target = readTarget(e.target)
    if (!target) return
    // Don't navigate clicks inside the popup — those are handled by the overlay
    if (target.element.closest('[data-popup-overlay]')) return

    e.preventDefault()
    if (target.disabled) return

    const resolution = resolveTarget(target)
    if (!resolution) return

    if (resolution.kind === 'rule') interactionStore.navigateRule(resolution.rule)
    else interactionStore.navigateRange(resolution.from, resolution.to)
  }

  onMounted(() => {
    document.addEventListener('mouseover', onDocMouseOver)
    document.addEventListener('click', onDocClickCapture, true)
    document.addEventListener('click', onDocClick)
  })

  onUnmounted(() => {
    disposeNavigation()
    document.removeEventListener('mouseover', onDocMouseOver)
    document.removeEventListener('click', onDocClickCapture, true)
    document.removeEventListener('click', onDocClick)
  })
}
