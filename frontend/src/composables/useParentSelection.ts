import { computed } from 'vue'
import type { ComputedRef } from 'vue'

/** Everything a parent picker needs from one entity kind. */
export interface ParentSelectionOptions<T extends { id: string }> {
  /**
   * The entity being edited; it cannot become its own parent. Use `null` for a
   * new entity that does not exist yet.
   */
  entityId: () => string | null
  /** The parent currently stored in the form. */
  parentId: () => string | null | undefined
  /** The direct children of an entity, from the displayed content. */
  childrenOf: (id: string) => readonly T[]
  /** Look up a candidate parent by id, from the displayed content. */
  entityById: (id: string) => T | undefined
  /** Write the chosen parent id back to the form. */
  setParentId: (id: string | null) => void
}

/** Every id in the subtree rooted at `rootId`, including the root itself. */
export function collectSubtreeIds<T extends { id: string }>(
  rootId: string | null,
  childrenOf: (id: string) => readonly T[],
): Set<string> {
  const result = new Set<string>()
  if (rootId === null) return result
  const queue = [rootId]
  while (queue.length > 0) {
    const current = queue.shift()!
    result.add(current)
    for (const child of childrenOf(current)) {
      queue.push(child.id)
    }
  }
  return result
}

/**
 * The one parent-selection rule for Rule and Index editing: exclude the
 * edited entity and its whole subtree from the candidates, and resolve the
 * selected parent through the display's own lookup. The caller supplies only
 * its entity kind's children and lookup accessors, so neither dialog walks the
 * tree itself.
 */
export function useParentSelection<T extends { id: string }>(
  options: ParentSelectionOptions<T>,
): {
  excludedIds: ComputedRef<Set<string>>
  selectedParent: ComputedRef<T | null>
  selectParent: (parent: T) => void
  clearParent: () => void
} {
  const excludedIds = computed(() =>
    collectSubtreeIds(options.entityId(), options.childrenOf),
  )

  const selectedParent = computed((): T | null => {
    const id = options.parentId()
    if (!id) return null
    return options.entityById(id) ?? null
  })

  function selectParent(parent: T): void {
    options.setParentId(parent.id)
  }

  function clearParent(): void {
    options.setParentId(null)
  }

  return { excludedIds, selectedParent, selectParent, clearParent }
}
