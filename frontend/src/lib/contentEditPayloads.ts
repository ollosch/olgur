import type {
  AmendVersionRequest,
  CreateRuleRequest,
  Rule,
  UpdateIndexEntryRequest,
  UpdateRuleRequest,
} from '@/types/domain'
import { normalizeOutgoingContent } from '@/lib/contentText'

/**
 * The fields a Rule edit collects. A Rule update also carries the stored sort
 * order, which the form never changes.
 */
export interface RuleEditValues {
  number: string
  title: string
  content: string
  parent_id?: string | null
}

/** Domain values and stored metadata for one Rule update write. */
export interface RuleUpdateValues extends RuleEditValues {
  sort_order: number
}

/** Domain values and computed sibling order for one Rule create write. */
export interface RuleCreateValues extends RuleEditValues {
  sort_order: number
}

/** One Rule create body for the create dialog and the mutation seam. */
export function buildRuleCreateRequest(values: RuleCreateValues): CreateRuleRequest {
  return {
    number: values.number,
    title: values.title,
    content: normalizeOutgoingContent(values.content),
    parent_id: values.parent_id ?? null,
    sort_order: values.sort_order,
  }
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
    content: normalizeOutgoingContent(values.content),
    parent_id: values.parent_id ?? null,
    sort_order: rule.sort_order,
  }
}

/** One Released Rule amendment body for the back-edit writer. */
export function buildRuleAmendRequest(
  snapshotId: string,
  expectedRevision: number,
  content: string,
): AmendVersionRequest {
  return {
    entity_type: 'rule',
    entity_id: snapshotId,
    expected_revision: expectedRevision,
    content: { content: normalizeOutgoingContent(content) },
  }
}

/** The fields an Index entry edit collects. */
export interface IndexEntryEditValues {
  term: string
  definition: string
  notes?: string | null
  parent_id?: string | null
  rule_refs?: string[]
  see_also?: string[]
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
    notes: values.notes ?? '',
    parent_id: values.parent_id ?? null,
    relations: {
      rule_refs: values.rule_refs ?? [],
      see_also: values.see_also ?? [],
    },
  }
}
