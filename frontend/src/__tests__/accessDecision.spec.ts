import { describe, it, expect } from 'vitest'
import { decideAccess } from '@/router/accessDecision'
import type { AccessSnapshot, RouteAccessTarget } from '@/router/accessDecision'

function target(overrides: Partial<RouteAccessTarget> = {}): RouteAccessTarget {
  return {
    name: 'system',
    fullPath: '/systems/abc',
    requiresAuth: false,
    requiresGuest: false,
    requiresSystemAccess: false,
    systemId: null,
    ...overrides,
  }
}

function snapshot(overrides: Partial<AccessSnapshot> = {}): AccessSnapshot {
  return {
    offline: false,
    signedIn: false,
    cachedSystemIds: [],
    ...overrides,
  }
}

describe('router access decision — offline', () => {
  it('admits the home landing page offline, even with nothing cached', () => {
    const decision = decideAccess(
      target({ name: 'home', fullPath: '/', requiresAuth: true }),
      snapshot({ offline: true }),
    )

    expect(decision).toEqual({ outcome: 'allow' })
  })

  it('admits a cached system and its child routes offline', () => {
    const snapshotOffline = snapshot({ offline: true, cachedSystemIds: ['abc'] })

    expect(
      decideAccess(
        target({
          fullPath: '/systems/abc',
          requiresAuth: true,
          requiresSystemAccess: true,
          systemId: 'abc',
        }),
        snapshotOffline,
      ),
    ).toEqual({ outcome: 'allow' })
    expect(
      decideAccess(
        target({
          name: 'system-rule',
          fullPath: '/systems/abc/rule/r1',
          requiresAuth: true,
          requiresSystemAccess: true,
          systemId: 'abc',
        }),
        snapshotOffline,
      ),
    ).toEqual({ outcome: 'allow' })
  })

  it('sends an uncached system to home offline', () => {
    const decision = decideAccess(
      target({
        fullPath: '/systems/xyz',
        requiresAuth: true,
        requiresSystemAccess: true,
        systemId: 'xyz',
      }),
      snapshot({ offline: true, signedIn: true, cachedSystemIds: ['abc'] }),
    )

    expect(decision).toEqual({ outcome: 'home' })
  })

  it('sends guest, account, and systemless system-access routes to home offline', () => {
    const snapshotOffline = snapshot({ offline: true, signedIn: true })
    const offline = (route: Partial<RouteAccessTarget>) =>
      decideAccess(target(route), snapshotOffline)

    expect(offline({ name: 'login', fullPath: '/login', requiresGuest: true })).toEqual({
      outcome: 'home',
    })
    expect(offline({ name: 'profile', fullPath: '/profile', requiresAuth: true })).toEqual({
      outcome: 'home',
    })
    expect(offline({ fullPath: '/systems/abc', requiresSystemAccess: true, systemId: null })).toEqual(
      { outcome: 'home' },
    )
  })
})

describe('router access decision — signed out', () => {
  it('admits the home landing page when a system is cached on the device', () => {
    const decision = decideAccess(
      target({ name: 'home', fullPath: '/', requiresAuth: true }),
      snapshot({ cachedSystemIds: ['abc'] }),
    )

    expect(decision).toEqual({ outcome: 'allow' })
  })

  it('admits a cached system and its child routes when signed out', () => {
    const cached = snapshot({ cachedSystemIds: ['abc'] })

    expect(
      decideAccess(
        target({
          fullPath: '/systems/abc',
          requiresAuth: true,
          requiresSystemAccess: true,
          systemId: 'abc',
        }),
        cached,
      ),
    ).toEqual({ outcome: 'allow' })
    expect(
      decideAccess(
        target({
          name: 'system-rule',
          fullPath: '/systems/abc/rule/r1',
          requiresAuth: true,
          requiresSystemAccess: true,
          systemId: 'abc',
        }),
        cached,
      ),
    ).toEqual({ outcome: 'allow' })
  })

  it('requires login with a redirect for an uncached system or a systemless system-access route', () => {
    const cached = snapshot({ cachedSystemIds: ['abc'] })

    expect(
      decideAccess(
        target({
          fullPath: '/systems/xyz',
          requiresAuth: true,
          requiresSystemAccess: true,
          systemId: 'xyz',
        }),
        cached,
      ),
    ).toEqual({ outcome: 'login', redirect: '/systems/xyz' })
    expect(
      decideAccess(
        target({ fullPath: '/systems/xyz', requiresAuth: true, requiresSystemAccess: true }),
        cached,
      ),
    ).toEqual({ outcome: 'login', redirect: '/systems/xyz' })
  })

  it('requires login for home when nothing is cached', () => {
    const decision = decideAccess(
      target({ name: 'home', fullPath: '/', requiresAuth: true }),
      snapshot(),
    )

    expect(decision).toEqual({ outcome: 'login', redirect: '/' })
  })

  it('requires login for an account screen even when a system is cached', () => {
    const decision = decideAccess(
      target({ name: 'profile', fullPath: '/profile', requiresAuth: true }),
      snapshot({ cachedSystemIds: ['abc'] }),
    )

    expect(decision).toEqual({ outcome: 'login', redirect: '/profile' })
  })
})

describe('router access decision — signed in and unguarded routes', () => {
  it('sends a signed-in user away from a guest route to home', () => {
    const decision = decideAccess(
      target({ name: 'login', fullPath: '/login', requiresGuest: true }),
      snapshot({ signedIn: true }),
    )

    expect(decision).toEqual({ outcome: 'home' })
  })

  it('admits a guest route and an unguarded route when signed out', () => {
    expect(
      decideAccess(
        target({ name: 'login', fullPath: '/login', requiresGuest: true }),
        snapshot(),
      ),
    ).toEqual({ outcome: 'allow' })
    expect(
      decideAccess(target({ name: 'unknown', fullPath: '/elsewhere' }), snapshot()),
    ).toEqual({ outcome: 'allow' })
  })

  it('admits authenticated and guest routes when the session matches', () => {
    expect(
      decideAccess(
        target({ name: 'home', fullPath: '/', requiresAuth: true }),
        snapshot({ signedIn: true }),
      ),
    ).toEqual({ outcome: 'allow' })
    expect(
      decideAccess(
        target({ name: 'reset-password-request', fullPath: '/reset-password-request', requiresGuest: true }),
        snapshot(),
      ),
    ).toEqual({ outcome: 'allow' })
  })
})
