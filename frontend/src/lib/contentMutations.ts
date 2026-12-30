import { markRaw } from 'vue'
import type { ApiResult } from '@/lib/http'
import {
  buildIndexEntryUpdateRequest,
  buildRuleAmendRequest,
  buildRuleCreateRequest,
  buildRuleUpdateRequest,
} from '@/lib/contentEditPayloads'
import type {
  IndexEntryEditValues,
  RuleCreateValues,
  RuleUpdateValues,
} from '@/lib/contentEditPayloads'
import { normalizeOutgoingContent } from '@/lib/contentText'
import type { ContentKind } from '@/lib/contentKinds'
import type {
  AmendVersionRequest,
  ApiResource,
  ContentMode,
  CreateRuleRequest,
  IndexEntry,
  Rule,
  RuleDeletionMode,
  UpdateIndexEntryRequest,
  UpdateRuleRequest,
} from '@/types/domain'

/** The content kinds a mutation can locate and replace by stable id. */
export type MutatedKind = Extract<ContentKind, 'rules' | 'index'>

/**
 * One change to an entity: a replacement entity, or a patch applied to the
 * entity found under the id. The patch form keeps a caller from handing over the
 * whole entity when it only knows part of it.
 */
export type EntityChange<T> = T | ((entity: T) => T)

/**
 * The one locate-and-replace rule for loaded and saved entity lists: find the
 * entity by its stable id and put the changed entity in its place. Every other
 * entity keeps its identity, and a list without the id is returned untouched so
 * a no-op mirror never invalidates the reader.
 */
export function locateAndReplace<T extends { id: string }>(
  items: T[],
  entityId: string,
  change: EntityChange<T>,
): T[] {
  const index = items.findIndex((item) => item.id === entityId)
  if (index === -1) return items
  const current = items[index]!
  const next = typeof change === 'function' ? (change as (entity: T) => T)(current) : change
  return items.map((item, position) => (position === index ? next : item))
}

/**
 * The one Rule append rule for the loaded content and the saved copy: a
 * created Rule goes after the existing list without touching any other Rule.
 */
export function appendRule(rules: Rule[], rule: Rule): Rule[] {
  return [...rules, rule]
}

/**
 * The one Rule removal rule for the loaded content and the saved copy. A
 * `re_parent` delete moves direct children up to the deleted Rule's parent;
 * a `recursive` delete removes the whole subtree. The tree is read from the
 * list itself, so both copies apply exactly the same rule.
 */
export function removeRuleSubtree(
  rules: Rule[],
  ruleId: string,
  mode: RuleDeletionMode,
): Rule[] {
  const deleted = rules.find((rule) => rule.id === ruleId)
  if (!deleted) return rules

  if (mode === 're_parent') {
    return rules
      .filter((rule) => rule.id !== ruleId)
      .map((rule) => (rule.parent_id === ruleId ? { ...rule, parent_id: deleted.parent_id } : rule))
  }

  const removed = new Set<string>([ruleId])
  let grew = true
  while (grew) {
    grew = false
    for (const rule of rules) {
      if (rule.parent_id !== null && removed.has(rule.parent_id) && !removed.has(rule.id)) {
        removed.add(rule.id)
        grew = true
      }
    }
  }
  return rules.filter((rule) => !removed.has(rule.id))
}

/** The saved source a successful write changed. */
export interface MutationSource {
  source: ContentMode
  /**
   * Only patch a Released copy cached from this version. A copy from another
   * release is left to the offline sync rather than mixing versions.
   */
  expectedVersionId?: string
}

/** One entity edit, in the two representations the reader and the copy use. */
export interface EntityEdit<T> {
  /**
   * The reader's loaded entity. Supply it only when the reader displays the
   * written source: a Draft write must never leak into a displayed Released
   * snapshot. Omit it to leave the loaded content alone (a back-edit is read
   * again on the next source switch).
   */
  live?: EntityChange<T>
  /**
   * The id that locates the loaded entity when it differs from the id in the
   * written source. Released snapshots carry a snapshot id while the reader
   * keys the loaded Rule by its stable draft id.
   */
  liveId?: string
  /** The device's saved copy in the written source. */
  saved: EntityChange<T>
}

/** What the mutation seam reads and writes; the content store supplies it. */
export interface ContentMutationDeps {
  /** The loaded Rules for one Module, or undefined when it has none loaded. */
  loadedRules(moduleId: string): Rule[] | undefined
  /** Replace one Module's loaded Rules. */
  storeRules(moduleId: string, rules: Rule[]): void
  /** The loaded Index entries for one Module, or undefined when it has none loaded. */
  loadedIndexEntries(moduleId: string): IndexEntry[] | undefined
  /** Replace one Module's loaded Index entries. */
  storeIndexEntries(moduleId: string, entries: IndexEntry[]): void
  /**
   * Patch the device's saved copy of one source kind after the write succeeded.
   * A missing copy is a no-op and a failure never fails the mutation.
   */
  patchSavedCopy<T>(
    systemId: string,
    moduleId: string,
    source: ContentMode,
    kind: MutatedKind,
    change: (items: T[]) => T[],
    expectedVersionId?: string,
  ): Promise<void>
  /** Whether this reader may only read content saved on the device. */
  isReadOnly(): boolean
  /** Whether the API permission map grants Draft reading for this Module. */
  canViewDraft(moduleId: string): boolean
  /** Whether the reader currently displays a Module's Draft source. */
  usesDraftContent(moduleId: string): boolean
  /** Refresh the manifest after a Released amendment. */
  refreshManifest(systemId: string): Promise<void>
  /** Authenticated HTTP write helpers supplied by the content store. */
  post<T, D = unknown>(url: string, data: D): Promise<ApiResult<T>>
  put<T, D = unknown>(url: string, data: D): Promise<ApiResult<T>>
  patch<T, D = unknown>(url: string, data: D): Promise<ApiResult<T>>
  del<T, D = unknown>(url: string, data?: D): Promise<ApiResult<T>>
}

/**
 * The one path every content write takes. The seam owns the permission/read-only
 * guard, request body, HTTP write, response normalization, and the live-versus-
 * saved mirroring rule; a caller supplies only domain values and identifiers.
 * No caller holds the entity it edits or decides which source is patched.
 */
export interface ContentMutationSeam {
  createRule(
    systemId: string,
    moduleId: string,
    values: RuleCreateValues,
  ): Promise<ApiResult<Rule>>
  updateRule(
    systemId: string,
    moduleId: string,
    ruleId: string,
    values: RuleUpdateValues,
  ): Promise<ApiResult<Rule>>
  amendReleasedRule(
    systemId: string,
    moduleId: string,
    versionId: string,
    snapshotId: string,
    expectedRevision: number,
    content: string,
    liveRuleId?: string | null,
  ): Promise<ApiResult<{ revision: number }>>
  updateIndexEntry(
    systemId: string,
    moduleId: string,
    entryId: string,
    values: IndexEntryEditValues,
  ): Promise<ApiResult<IndexEntry>>
  deleteRule(
    systemId: string,
    moduleId: string,
    ruleId: string,
    mode: RuleDeletionMode,
  ): Promise<ApiResult<void>>
  /** Locate-and-replace one Rule in the loaded and saved copies. */
  editRule(
    systemId: string,
    moduleId: string,
    ruleId: string,
    edit: EntityEdit<Rule>,
    source: MutationSource,
  ): Promise<void>
  /** Locate-and-replace one Index entry in the loaded and saved copies. */
  editIndexEntry(
    systemId: string,
    moduleId: string,
    entryId: string,
    edit: EntityEdit<IndexEntry>,
    source: MutationSource,
  ): Promise<void>
}

export function createContentMutations(deps: ContentMutationDeps): ContentMutationSeam {
  function draftWriteGuard(
    moduleId: string,
  ): { ok: false; errors: { form: string } } | null {
    if (deps.isReadOnly() || !deps.canViewDraft(moduleId)) {
      return { ok: false, errors: { form: 'Sign in and reconnect to save changes.' } }
    }
    return null
  }

  function normalizeSavedRule(responseData: ApiResource<Rule>): Rule {
    const raw = markRaw(responseData.data)
    return markRaw({
      ...raw,
      content: normalizeOutgoingContent(raw.content),
    })
  }

  function mirrorSavedCopy<T>(
    systemId: string,
    moduleId: string,
    kind: MutatedKind,
    change: (items: T[]) => T[],
    source: MutationSource,
  ): Promise<void> {
    return deps.patchSavedCopy(
      systemId,
      moduleId,
      source.source,
      kind,
      change,
      source.expectedVersionId,
    )
  }

  async function applyRuleEdit(
    systemId: string,
    moduleId: string,
    ruleId: string,
    edit: EntityEdit<Rule>,
    source: MutationSource,
  ): Promise<void> {
    if (edit.live !== undefined) {
      const loaded = deps.loadedRules(moduleId)
      if (loaded) {
        deps.storeRules(moduleId, locateAndReplace(loaded, edit.liveId ?? ruleId, edit.live))
      }
    }
    await mirrorSavedCopy(
      systemId,
      moduleId,
      'rules',
      (items: Rule[]) => locateAndReplace(items, ruleId, edit.saved),
      source,
    )
  }

  async function applyIndexEdit(
    systemId: string,
    moduleId: string,
    entryId: string,
    edit: EntityEdit<IndexEntry>,
    source: MutationSource,
  ): Promise<void> {
    if (edit.live !== undefined) {
      const loaded = deps.loadedIndexEntries(moduleId)
      if (loaded) deps.storeIndexEntries(moduleId, locateAndReplace(loaded, entryId, edit.live))
    }
    await mirrorSavedCopy(
      systemId,
      moduleId,
      'index',
      (items: IndexEntry[]) => locateAndReplace(items, entryId, edit.saved),
      source,
    )
  }

  async function applyRuleAppend(
    systemId: string,
    moduleId: string,
    rule: Rule,
    source: MutationSource,
    live: boolean,
  ): Promise<void> {
    if (live) {
      const loaded = deps.loadedRules(moduleId)
      if (loaded) deps.storeRules(moduleId, appendRule(loaded, rule))
    }
    await mirrorSavedCopy(
      systemId,
      moduleId,
      'rules',
      (items: Rule[]) => appendRule(items, rule),
      source,
    )
  }

  async function applyRuleDelete(
    systemId: string,
    moduleId: string,
    ruleId: string,
    mode: RuleDeletionMode,
    source: MutationSource,
    live: boolean,
  ): Promise<void> {
    if (live) {
      const loaded = deps.loadedRules(moduleId)
      if (loaded) deps.storeRules(moduleId, removeRuleSubtree(loaded, ruleId, mode))
    }
    await mirrorSavedCopy(
      systemId,
      moduleId,
      'rules',
      (items: Rule[]) => removeRuleSubtree(items, ruleId, mode),
      source,
    )
  }

  return {
    async createRule(systemId, moduleId, values) {
      const guard = draftWriteGuard(moduleId)
      if (guard) return guard

      const result = await deps.post<ApiResource<Rule>, CreateRuleRequest>(
        `/systems/${systemId}/modules/${moduleId}/rules`,
        buildRuleCreateRequest(values),
      )

      if (!result.ok) return result

      const stored = normalizeSavedRule(result.data)
      await applyRuleAppend(
        systemId,
        moduleId,
        stored,
        { source: 'draft' },
        deps.usesDraftContent(moduleId),
      )
      return { ok: true, data: stored }
    },

    async updateRule(systemId, moduleId, ruleId, values) {
      const guard = draftWriteGuard(moduleId)
      if (guard) return guard

      const result = await deps.put<ApiResource<Rule>, UpdateRuleRequest>(
        `/systems/${systemId}/modules/${moduleId}/rules/${ruleId}`,
        buildRuleUpdateRequest({ sort_order: values.sort_order }, values),
      )

      if (!result.ok) return result

      const stored = normalizeSavedRule(result.data)
      await applyRuleEdit(
        systemId,
        moduleId,
        ruleId,
        {
          // A Draft edit must not leak into the released snapshot shown to the
          // reader, so the loaded Rules only change while Draft is displayed.
          live: deps.usesDraftContent(moduleId) ? stored : undefined,
          saved: stored,
        },
        { source: 'draft' },
      )
      return { ok: true, data: stored }
    },

    async amendReleasedRule(
      systemId,
      moduleId,
      versionId,
      snapshotId,
      expectedRevision,
      content,
      liveRuleId = null,
    ) {
      const guard = draftWriteGuard(moduleId)
      if (guard) return guard

      const canonicalContent = normalizeOutgoingContent(content)
      const result = await deps.patch<ApiResource<{ revision: number }>, AmendVersionRequest>(
        `/systems/${systemId}/modules/${moduleId}/versions/${versionId}/amend`,
        buildRuleAmendRequest(snapshotId, expectedRevision, content),
      )

      if (!result.ok) return { ok: false, errors: result.errors }

      await deps.refreshManifest(systemId)

      // The amended content belongs to the snapshot the reader can switch to,
      // so patch the saved Released copy when it was cached from that same
      // version. When Released is the displayed source, also update the reader's
      // Rule now; a Draft-displayed amendment (the follow-up to a Draft edit)
      // leaves the Draft view alone. A copy from another release is left to the
      // offline sync.
      const releaseIsDisplayed = !deps.usesDraftContent(moduleId)
      await applyRuleEdit(
        systemId,
        moduleId,
        snapshotId,
        {
          live:
            releaseIsDisplayed && liveRuleId !== null
              ? (rule) => ({ ...rule, content: canonicalContent })
              : undefined,
          liveId: liveRuleId ?? undefined,
          saved: (rule) => ({ ...rule, content: canonicalContent }),
        },
        { source: 'release', expectedVersionId: versionId },
      )

      return { ok: true, data: result.data.data }
    },

    async updateIndexEntry(systemId, moduleId, entryId, values) {
      if (deps.isReadOnly() || !deps.canViewDraft(moduleId)) {
        return {
          ok: false,
          errors: { form: 'Sign in and reconnect to edit this content.' },
        }
      }

      const result = await deps.put<ApiResource<IndexEntry>, UpdateIndexEntryRequest>(
        `/systems/${systemId}/modules/${moduleId}/index-entries/${entryId}`,
        buildIndexEntryUpdateRequest(values),
      )

      if (!result.ok) return result

      const raw = markRaw(result.data.data)
      await applyIndexEdit(
        systemId,
        moduleId,
        entryId,
        {
          live: deps.usesDraftContent(moduleId) ? raw : undefined,
          saved: raw,
        },
        { source: 'draft' },
      )
      return { ok: true, data: raw }
    },

    async deleteRule(systemId, moduleId, ruleId, mode) {
      if (deps.isReadOnly() || !deps.canViewDraft(moduleId)) {
        return {
          ok: false,
          errors: { form: 'Sign in and reconnect to delete this content.' },
        }
      }

      const result = await deps.del<void, { mode: RuleDeletionMode }>(
        `/systems/${systemId}/modules/${moduleId}/rules/${ruleId}`,
        { mode },
      )

      if (result.ok) {
        // A deletion is a Draft write: it never removes a Rule from a displayed
        // Released snapshot. The saved Draft copy applies the same removal rule.
        await applyRuleDelete(
          systemId,
          moduleId,
          ruleId,
          mode,
          { source: 'draft' },
          deps.usesDraftContent(moduleId),
        )
      }

      return result
    },

    editRule(systemId, moduleId, ruleId, edit, source) {
      return applyRuleEdit(systemId, moduleId, ruleId, edit, source)
    },

    editIndexEntry(systemId, moduleId, entryId, edit, source) {
      return applyIndexEdit(systemId, moduleId, entryId, edit, source)
    },
  }
}
