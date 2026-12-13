import type { Rule, UpdateIndexEntryRequest, UpdateRuleRequest } from '@/types/domain'

/**
 * The fields a Rule edit collects. The request body also carries the Rule's
 * stored sort order, which the form never changes.
 */
export interface RuleEditValues {
  number: string
  title: string
  content: string
  parent_id: string | null
}

/**
 * One Rule update body for every Rule writer (the edit dialog and the
 * back-edit draft fix), so they cannot disagree about the fields they send.
 */
export function buildRuleUpdateRequest(
  rule: Pick<Rule, 'sort_order'>,
  values: RuleEditValues,
): UpdateRuleRequest {
  return {
    number: values.number,
    title: values.title,
    content: values.content,
    parent_id: values.parent_id ?? null,
    sort_order: rule.sort_order,
  }
}

/** The fields an Index entry edit collects. */
export interface IndexEntryEditValues {
  term: string
  definition: string
  notes: string
  parent_id: string | null
  rule_refs: string[] | undefined
  see_also: string[] | undefined
}

/**
 * The parallel Index-entry update body, normalizing absent relation lists to
 * empty arrays and an absent parent to null.
 */
export function buildIndexEntryUpdateRequest(
  values: IndexEntryEditValues,
): UpdateIndexEntryRequest {
  return {
    term: values.term,
    definition: values.definition,
    notes: values.notes,
    parent_id: values.parent_id ?? null,
    relations: {
      rule_refs: values.rule_refs ?? [],
      see_also: values.see_also ?? [],
    },
  }
}
