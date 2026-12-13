import { useContentStore } from '@/stores/content'
import type { RuleLinkContext } from '@/lib/ruleReferences'
import type { Rule } from '@/types/domain'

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
} {
  const contentStore = useContentStore()

  /**
   * Read the nearest rendered Rule link at or above `node`. Returns null for
   * anything that is not a link, including acronym triggers.
   */
  function readTarget(node: EventTarget | null): RuleLinkTarget | null {
    if (!(node instanceof HTMLElement)) return null

    const element = node.closest<HTMLElement>('[data-rule-number], [data-rule-range]')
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
   * Resolve a target to its destination. A range resolves both endpoints in one
   * call through the shared Rule-reference policy, so a cross-Module or broken
   * range yields null exactly as rendering classifies it.
   */
  function resolveTarget(target: RuleLinkTarget): RuleLinkResolution | null {
    if (target.kind === 'rule') {
      const rule = contentStore.resolveRuleReference(target.reference, target.context)
      return rule ? { kind: 'rule', rule } : null
    }

    const endpoints = contentStore.resolveRuleRange(target.reference, target.context)
    return endpoints ? { kind: 'range', from: endpoints.from, to: endpoints.to } : null
  }

  return { readTarget, resolveTarget }
}
