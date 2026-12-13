/**
 * Whether a navigation target may proceed. The router guard supplies a plain
 * target description and an access snapshot; it applies the returned outcome.
 */
export interface RouteAccessTarget {
  /** Resolved route name, or null for an unnamed match. */
  name: string | null
  /** Full path used as the post-login redirect. */
  fullPath: string
  requiresAuth: boolean
  requiresGuest: boolean
  requiresSystemAccess: boolean
  /** The target System, when the route carries one. */
  systemId: string | null
}

/** Device and session facts the decision needs, as plain data. */
export interface AccessSnapshot {
  offline: boolean
  signedIn: boolean
  /** Systems with a device copy; grants device-local reading. */
  cachedSystemIds: readonly string[]
}

export type AccessDecision =
  | { outcome: 'allow' }
  | { outcome: 'login'; redirect: string }
  | { outcome: 'home' }

function hasCachedSystem(target: RouteAccessTarget, snapshot: AccessSnapshot): boolean {
  return (
    target.requiresSystemAccess &&
    target.systemId !== null &&
    snapshot.cachedSystemIds.includes(target.systemId)
  )
}

export function decideAccess(
  target: RouteAccessTarget,
  snapshot: AccessSnapshot,
): AccessDecision {
  // Offline is a whitelist: the cached-systems landing page plus pinned systems
  // (child routes inherit `requiresSystemAccess`). Everything else — guest auth
  // screens, account screens, and uncached systems — falls back to home.
  if (snapshot.offline) {
    if (target.name === 'home') return { outcome: 'allow' }
    if (hasCachedSystem(target, snapshot)) return { outcome: 'allow' }
    return { outcome: 'home' }
  }

  // Device-local reading remains available when signed out: a guest may open
  // systems already cached on this device (and the cached-systems landing page),
  // but cannot reach uncached systems or account screens.
  if (target.requiresAuth && !snapshot.signedIn) {
    if (target.name === 'home' && snapshot.cachedSystemIds.length > 0) {
      return { outcome: 'allow' }
    }
    if (hasCachedSystem(target, snapshot)) return { outcome: 'allow' }
    return { outcome: 'login', redirect: target.fullPath }
  }

  if (target.requiresGuest && snapshot.signedIn) return { outcome: 'home' }

  return { outcome: 'allow' }
}
