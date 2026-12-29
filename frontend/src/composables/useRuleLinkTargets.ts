import { useContentStore } from '@/stores/content'
import type { RuleLinkContext, RuleLinkState } from '@/lib/ruleReferences'
import type { Rule } from '@/types/domain'

const UNAVAILABLE_MESSAGES: Record<RuleLinkState, string> = {
  active: 'Target unavailable.',
  unavailable: 'Rule unavailable.',
  error: 'Rule unavailable: content failed to load.',
  ambiguous: 'Rule unavailable: rule number is ambiguous across Modules.',
  inactive: 'Target unavailable.',
}

const RULE_LINK_STATES = Object.keys(UNAVAILABLE_MESSAGES) as RuleLinkState[]

function isRuleLinkState(value: string | undefined): value is RuleLinkState {
  return value !== undefined && RULE_LINK_STATES.includes(value as RuleLinkState)
}

/**
 * A rendered Rule link read off the DOM: the reference it advertises, the
 * Module context it resolves in, and whether the renderer disabled it.
 */
export interface RuleLinkTarget {
  /** The element that carries the link attributes. */
  element: HTMLElement
  /** Whether the reference names one Rule or a range of Rules. */
  kind: 'rule' | 'range'
  /** The rendered reference: a Rule number or a range string. */
  reference: string
  /** Explicit Module slug from `data-rule-module`, else the enclosing context. */
  context: RuleLinkContext
  /** Rendering classified this link as not navigable. */
  disabled: boolean
}

/** The destination a Rule link resolves to. */
export type RuleLinkResolution =
  | { kind: 'rule'; rule: Rule }
  | { kind: 'range'; from: Rule; to: Rule }

/**
 * The one Rule-link delegation interface.
 *
 * Readers, the popup, and search all map an element to a target and resolve
 * that target here, so the DOM contract (`data-rule-number`,
 * `data-rule-range`, `data-rule-module`, `data-rule-context`,
 * `data-rule-disabled`), the Module-context precedence, and the one
 * Rule-reference resolution are read in a single place. Callers never parse a
 * range or read a context attribute themselves.
 */
export function useRuleLinkTargets(): {
  readTarget: (node: EventTarget | null) => RuleLinkTarget | null
  resolveTarget: (target: RuleLinkTarget) => RuleLinkResolution | null
  unavailableMessage: (target: RuleLinkTarget) => string
} {
  const contentStore = useContentStore()

  /**
   * Read the nearest rendered Rule link anchor at or above `node`. Non-anchor
   * elements carrying rule attributes (such as a search result row's number
   * span) are not links and stay with their container. Returns null for
   * anything that is not a link, including acronym triggers.
   */
  function readTarget(node: EventTarget | null): RuleLinkTarget | null {
    if (!(node instanceof HTMLElement)) return null

    const element = node.closest<HTMLElement>('a[data-rule-number], a[data-rule-range]')
    if (!element) return null

    const number = element.dataset['ruleNumber']
    const range = element.dataset['ruleRange']
    const reference = number ?? range
    if (!reference) return null

    return {
      element,
      kind: number === undefined ? 'range' : 'rule',
      reference,
      context: {
        moduleSlug: element.dataset['ruleModule'] ?? undefined,
        moduleId:
          element.closest<HTMLElement>('[data-rule-context]')?.dataset['ruleContext'] ?? undefined,
      },
      disabled: element.dataset['ruleDisabled'] !== undefined,
    }
  }

  /**
   * Re-attach the rendered Module qualifier so the shared parser sees the same
   * reference the renderer parsed, including per-endpoint range qualifiers.
   */
  function fullReference(target: RuleLinkTarget): string {
    return target.context.moduleSlug
      ? `${target.context.moduleSlug}:${target.reference}`
      : target.reference
  }

  /**
   * Resolve a target to its destination. A range resolves both endpoints in one
   * call through the shared Rule-reference policy, so a cross-Module, reversed,
   * orphan, or broken range yields null exactly as rendering classifies it.
   */
  function resolveTarget(target: RuleLinkTarget): RuleLinkResolution | null {
    if (target.kind === 'rule') {
      const rule = contentStore.resolveRuleReference(fullReference(target), target.context)
      return rule ? { kind: 'rule', rule } : null
    }

    const endpoints = contentStore.resolveRuleRange(fullReference(target), target.context)
    return endpoints ? { kind: 'range', from: endpoints.from, to: endpoints.to } : null
  }

  /**
   * Explain why a Rule link has no navigable target. The rendered state wins
   * when present; otherwise the live resolution state supplies the reason.
   */
  function unavailableMessage(target: RuleLinkTarget): string {
    const renderedState = target.element.dataset['ruleState']
    const state = isRuleLinkState(renderedState)
      ? renderedState
      : contentStore.ruleReferenceState(fullReference(target), target.context)
    return UNAVAILABLE_MESSAGES[state]
  }

  return { readTarget, resolveTarget, unavailableMessage }
}
