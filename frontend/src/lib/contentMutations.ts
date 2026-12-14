import type { ContentKind } from '@/lib/contentKinds'
import type { ContentMode, IndexEntry, Rule, RuleDeletionMode } from '@/types/domain'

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

/** Options for a Rule deletion. */
export interface RuleDeletionOptions extends MutationSource {
  /** Whether the reader displays the written source, so the loaded subtree goes too. */
  live: boolean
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
}

/**
 * The one path a successful content write takes: locate the entity by id in the
 * displayed source, apply the change, and mirror it to the device's saved copy
 * of the written source. No caller holds the entity it edits.
 */
export interface ContentMutationSeam {
  editRule(
    systemId: string,
    moduleId: string,
    ruleId: string,
    edit: EntityEdit<Rule>,
    source: MutationSource,
  ): Promise<void>
  editIndexEntry(
    systemId: string,
    moduleId: string,
    entryId: string,
    edit: EntityEdit<IndexEntry>,
    source: MutationSource,
  ): Promise<void>
  deleteRule(
    systemId: string,
    moduleId: string,
    ruleId: string,
    mode: RuleDeletionMode,
    options: RuleDeletionOptions,
  ): Promise<void>
}

export function createContentMutations(deps: ContentMutationDeps): ContentMutationSeam {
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

  return {
    async editRule(systemId, moduleId, ruleId, edit, source) {
      if (edit.live !== undefined) {
        const loaded = deps.loadedRules(moduleId)
        if (loaded) {
          deps.storeRules(
            moduleId,
            locateAndReplace(loaded, edit.liveId ?? ruleId, edit.live),
          )
        }
      }
      await mirrorSavedCopy(
        systemId,
        moduleId,
        'rules',
        (items: Rule[]) => locateAndReplace(items, ruleId, edit.saved),
        source,
      )
    },

    async editIndexEntry(systemId, moduleId, entryId, edit, source) {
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
    },

    async deleteRule(systemId, moduleId, ruleId, mode, options) {
      if (options.live) {
        const loaded = deps.loadedRules(moduleId)
        if (loaded) deps.storeRules(moduleId, removeRuleSubtree(loaded, ruleId, mode))
      }
      await mirrorSavedCopy(
        systemId,
        moduleId,
        'rules',
        (items: Rule[]) => removeRuleSubtree(items, ruleId, mode),
        options,
      )
    },
  }
}
