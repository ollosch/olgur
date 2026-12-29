import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Rule, IndexEntry } from '@/types/domain'

export type PopupContent =
  | { type: 'rule'; rule: Rule }
  | { type: 'range'; rules: Rule[] }
  | { type: 'acronym'; entries: IndexEntry[] }
  | { type: 'message'; message: string }

interface PopupState {
  visible: boolean
  content: PopupContent | null
  x: number
  y: number
  above: boolean
}

/**
 * The navigation outcome for a resolved Rule link. The reader's Rule-link
 * delegation registers it once; the popup uses the same registration, so a
 * popup link can never navigate through a different path than the reader.
 */
export interface RuleLinkNavigation {
  navigateRule(rule: Rule): void
  navigateRange(from: Rule, to: Rule): void
}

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

  // Navigation outcome registered once by the reader's Rule-link delegation
  let navigation: RuleLinkNavigation | null = null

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

  /** Explicit dismissal (outside tap, Escape) without the hover-out delay. */
  function dismiss(): void {
    if (showTimer) {
      clearTimeout(showTimer)
      showTimer = null
    }
    if (hideTimer) {
      clearTimeout(hideTimer)
      hideTimer = null
    }
    popupState.value.visible = false
  }

  /**
   * Register the reader's navigation outcome. Returns a disposer that only
   * clears the registration it created, so a later reader can never be
   * unregistered by an earlier one.
   */
  function registerNavigation(handlers: RuleLinkNavigation): () => void {
    navigation = handlers
    return () => {
      if (navigation === handlers) navigation = null
    }
  }

  /** Returns whether a registered navigation outcome handled the Rule. */
  function navigateRule(rule: Rule): boolean {
    popupState.value.visible = false
    if (!navigation) return false
    navigation.navigateRule(rule)
    return true
  }

  /** Returns whether a registered navigation outcome handled the range. */
  function navigateRange(from: Rule, to: Rule): boolean {
    popupState.value.visible = false
    if (!navigation) return false
    navigation.navigateRange(from, to)
    return true
  }

  return {
    popupState,
    hide,
    keepOpen,
    dismiss,
    registerNavigation,
    navigateRule,
    navigateRange,
  }
})
