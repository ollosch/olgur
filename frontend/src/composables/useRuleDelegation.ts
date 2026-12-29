import { onMounted, onUnmounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useAppSettingsStore } from '@/stores/appSettings'
import {
  useInteractionStore,
  type PopupContent,
  type RuleLinkNavigation,
} from '@/stores/interaction'
import { useContentStore } from '@/stores/content'
import {
  useRuleLinkTargets,
  type RuleLinkResolution,
  type RuleLinkTarget,
} from '@/composables/useRuleLinkTargets'
import type { Rule, IndexEntry } from '@/types/domain'

/** The reader's Rule-link navigation outcome plus the acronym Index lookup. */
export interface RuleDelegationOptions extends RuleLinkNavigation {
  getIndexEntriesMap?: () => Map<string, IndexEntry[]>
}

const HOVER_DELAY_MS = 150
const TOUCH_MOUSE_SUPPRESSION_MS = 1000
const POPUP_MAX_WIDTH = 320
const POPUP_MARGIN = 16

interface TriggerMatch {
  target: RuleLinkTarget | null
  acronym: HTMLElement | null
}

/**
 * Attaches a single document-level pointer-aware delegation seam.
 * - a[data-rule-number]  → rule popup on hover/tap, navigate on mouse click
 * - a[data-rule-range]   → range popup on hover/tap, navigate on mouse click
 * - [data-acronym-term]  → acronym popup on hover/tap
 * - Inside popup overlay → keep open; overlay handles its own link clicks
 * - Outside tap/pointerdown or Escape → dismiss
 * - Anything else       → hide
 *
 * Mouse hover keeps the 150ms delay and desktop click keeps direct navigation.
 * Touch/pen input opens popups immediately on the first tap and suppresses
 * navigation; the popup's Open actions perform navigation. Synthesized mouse
 * events after touch are ignored so a tap cannot open or navigate twice.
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
  const { readTarget, resolveTarget, unavailableMessage } = useRuleLinkTargets()
  let showTimer: ReturnType<typeof setTimeout> | null = null
  let activeEl: HTMLElement | null = null
  let suppressedTrigger: HTMLElement | null = null
  let suppressMouseUntil = 0

  const disposeNavigation = interactionStore.registerNavigation(options)

  function clearShowTimer(): void {
    if (showTimer) {
      clearTimeout(showTimer)
      showTimer = null
    }
  }

  function clearActiveTrigger(): void {
    clearShowTimer()
    activeEl = null
  }

  function dismissPopup(): void {
    clearActiveTrigger()
    interactionStore.dismiss()
  }

  function popupX(rect: DOMRect): number {
    const margin = POPUP_MARGIN
    let left = rect.left
    if (left + POPUP_MAX_WIDTH > window.innerWidth - margin) {
      left = Math.max(8, window.innerWidth - POPUP_MAX_WIDTH - margin)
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
    if (fromIdx === -1 || toIdx === -1 || toIdx < fromIdx) return []
    return flattened.slice(fromIdx, toIdx + 1)
  }

  function targetElement(node: EventTarget | null): HTMLElement | null {
    return node instanceof HTMLElement ? node : null
  }

  function isInsidePopup(element: HTMLElement): boolean {
    return element.closest('[data-popup-overlay]') !== null
  }

  function findAcronym(element: HTMLElement): HTMLElement | null {
    return element.closest<HTMLElement>('[data-acronym-term]')
  }

  function findTrigger(element: HTMLElement): TriggerMatch {
    const target = readTarget(element)
    const acronym = target ? null : findAcronym(element)
    return { target, acronym }
  }

  function isTouchPointer(e: Event): boolean {
    const pointerType = (e as PointerEvent).pointerType
    return pointerType === 'touch' || pointerType === 'pen'
  }

  function suppressMouseFor(element: HTMLElement): void {
    suppressedTrigger = element
    suppressMouseUntil = Date.now() + TOUCH_MOUSE_SUPPRESSION_MS
  }

  function isMouseSuppressedFor(element: HTMLElement | null): boolean {
    if (!element || !suppressedTrigger) return false
    if (Date.now() >= suppressMouseUntil) {
      suppressedTrigger = null
      return false
    }
    return (
      element === suppressedTrigger ||
      element.contains(suppressedTrigger) ||
      suppressedTrigger.contains(element)
    )
  }

  function showPopup(content: PopupContent, rect: DOMRect): void {
    const { y, above } = popupY(rect)
    state.value = {
      visible: true,
      content,
      x: popupX(rect),
      y,
      above,
    }
  }

  function resolveTargetForNavigation(target: RuleLinkTarget): RuleLinkResolution | null {
    return target.disabled ? null : resolveTarget(target)
  }

  function isUnavailableTarget(target: RuleLinkTarget): boolean {
    return resolveTargetForNavigation(target) === null
  }

  /**
   * Visible top-level Index entries matching an acronym term; hidden and nested
   * entries are excluded.
   */
  function acronymEntries(term: string): IndexEntry[] | null {
    const entries = options.getIndexEntriesMap?.().get(term)
    const visibleIds = contentStore.visibleIndexEntryIds
    const topLevel = entries?.filter(
      (entry) => entry.parent_id === null && visibleIds.has(entry.id),
    )
    return topLevel && topLevel.length > 0 ? topLevel : null
  }

  function isMissingAcronym(acronym: HTMLElement): boolean {
    return acronymEntries(acronym.dataset['acronymTerm'] ?? '') === null
  }

  function showUnavailableFor(target: RuleLinkTarget, rect: DOMRect): void {
    interactionStore.keepOpen()
    showPopup({ type: 'message', message: unavailableMessage(target) }, rect)
  }

  function openTargetPopup(
    target: RuleLinkTarget,
    rect: DOMRect,
    resolution: RuleLinkResolution | null = resolveTargetForNavigation(target),
  ): void {
    if (!resolution) {
      showUnavailableFor(target, rect)
      return
    }
    showPopup(
      resolution.kind === 'rule'
        ? { type: 'rule', rule: resolution.rule }
        : { type: 'range', rules: rangePopupRules(resolution.from, resolution.to) },
      rect,
    )
  }

  function openAcronymPopup(term: string, rect: DOMRect): void {
    const entries = acronymEntries(term)
    if (entries) {
      showPopup({ type: 'acronym', entries }, rect)
      return
    }
    showPopup({ type: 'message', message: `No Index entry found for \`${term}\`` }, rect)
  }

  function handleTouchTap(
    element: HTMLElement,
    e: Event,
    match: TriggerMatch = findTrigger(element),
    resolution?: RuleLinkResolution | null,
  ): void {
    const { target, acronym } = match
    const trigger = target?.element ?? acronym

    if (!trigger) {
      dismissPopup()
      return
    }

    clearActiveTrigger()
    suppressMouseFor(trigger)
    e.preventDefault()

    if (acronym && !appSettings.acronymPopups) {
      dismissPopup()
      return
    }

    // Trigger found — cancel any pending hide before replacing the popup
    interactionStore.keepOpen()

    const rect = trigger.getBoundingClientRect()
    if (target) {
      openTargetPopup(target, rect, resolution)
    } else if (acronym) {
      openAcronymPopup(acronym.dataset['acronymTerm'] ?? '', rect)
    }
  }

  function onDocMouseOver(e: MouseEvent): void {
    const element = targetElement(e.target)
    if (!element) return

    const { target, acronym: rawAcronym } = findTrigger(element)
    const acronym = rawAcronym && appSettings.acronymPopups ? rawAcronym : null
    const trigger = target?.element ?? acronym
    const insidePopup = isInsidePopup(element)

    if (insidePopup) {
      const unavailable =
        (target && isUnavailableTarget(target)) ||
        (acronym && isMissingAcronym(acronym))
      if (!trigger || !unavailable) {
        clearActiveTrigger()
        interactionStore.keepOpen()
        return
      }
    } else if (!trigger) {
      clearActiveTrigger()
      interactionStore.hide()
      return
    }

    if (!trigger) return

    // Ignore the mouseover browsers synthesize after a touch/pen tap.
    if (isMouseSuppressedFor(trigger)) return

    // Trigger found — cancel any pending hide before doing anything else
    interactionStore.keepOpen()

    if (trigger === activeEl) return // still on same trigger

    activeEl = trigger
    clearShowTimer()

    const rect = trigger.getBoundingClientRect()

    if (target) {
      showTimer = setTimeout(() => {
        showTimer = null
        openTargetPopup(target, rect)
      }, HOVER_DELAY_MS)
      return
    }

    if (!acronym) return
    const term = acronym.dataset['acronymTerm'] ?? ''
    showTimer = setTimeout(() => {
      showTimer = null
      openAcronymPopup(term, rect)
    }, HOVER_DELAY_MS)
  }

  function onDocPointerDown(e: PointerEvent): void {
    const element = targetElement(e.target)
    if (!element) return

    if (isInsidePopup(element)) {
      if (isTouchPointer(e)) {
        const match = findTrigger(element)
        if (match.target) {
          const resolution = resolveTargetForNavigation(match.target)
          if (!resolution) {
            handleTouchTap(element, e, match, resolution)
            return
          }
        } else if (
          match.acronym &&
          appSettings.acronymPopups &&
          isMissingAcronym(match.acronym)
        ) {
          handleTouchTap(element, e, match)
          return
        }
      }
      interactionStore.keepOpen()
      return
    }

    if (isTouchPointer(e)) {
      handleTouchTap(element, e)
      return
    }

    // A real mouse pointerdown clears any touch suppression for future events.
    if (e.pointerType === 'mouse') {
      suppressedTrigger = null
      suppressMouseUntil = 0
    }

    // Outside pointerdown on non-trigger content dismisses the popup.
    const { target, acronym } = findTrigger(element)
    if (!target && !acronym) {
      dismissPopup()
    }
  }

  function onDocClickCapture(e: MouseEvent): void {
    const element = targetElement(e.target)
    if (!element) return

    const insidePopup = isInsidePopup(element)
    const { target, acronym } = findTrigger(element)

    if (target?.disabled) {
      // Inside the popup, the overlay handles its own links in place.
      if (insidePopup) return
      e.preventDefault()
      e.stopPropagation()
      if (isMouseSuppressedFor(target.element)) return
      clearActiveTrigger()
      showUnavailableFor(target, target.element.getBoundingClientRect())
      return
    }

    const trigger = target?.element ?? acronym
    if (!insidePopup && trigger && isMouseSuppressedFor(trigger)) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  function onDocClick(e: MouseEvent): void {
    // Another owner (for example a search link handled through the shared
    // navigation outcome) already handled this click; never navigate twice.
    if (e.defaultPrevented) return
    const element = targetElement(e.target)
    if (!element) return

    // Don't navigate clicks inside the popup — those are handled by the overlay
    if (isInsidePopup(element)) return

    if (isTouchPointer(e)) {
      const match = findTrigger(element)
      const trigger = match.target?.element ?? match.acronym
      if (isMouseSuppressedFor(trigger)) return
      handleTouchTap(element, e, match)
      return
    }

    const target = readTarget(element)
    if (!target) return
    if (isMouseSuppressedFor(target.element)) {
      e.preventDefault()
      return
    }

    e.preventDefault()
    const resolution = resolveTargetForNavigation(target)
    if (!resolution) {
      clearActiveTrigger()
      showUnavailableFor(target, target.element.getBoundingClientRect())
      return
    }

    if (resolution.kind === 'rule') interactionStore.navigateRule(resolution.rule)
    else interactionStore.navigateRange(resolution.from, resolution.to)
  }

  function onDocKeyDown(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return
    dismissPopup()
  }

  onMounted(() => {
    document.addEventListener('mouseover', onDocMouseOver)
    document.addEventListener('pointerdown', onDocPointerDown)
    document.addEventListener('click', onDocClickCapture, true)
    document.addEventListener('click', onDocClick)
    document.addEventListener('keydown', onDocKeyDown)
  })

  onUnmounted(() => {
    disposeNavigation()
    clearShowTimer()
    document.removeEventListener('mouseover', onDocMouseOver)
    document.removeEventListener('pointerdown', onDocPointerDown)
    document.removeEventListener('click', onDocClickCapture, true)
    document.removeEventListener('click', onDocClick)
    document.removeEventListener('keydown', onDocKeyDown)
  })
}
