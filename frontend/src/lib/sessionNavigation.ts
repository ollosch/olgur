import type { Router, RouteLocationNormalized } from 'vue-router'

function isSafeRedirectTarget(value: unknown): value is string {
  if (typeof value !== 'string') return false
  // Must be a rooted internal path: a single leading slash, never protocol-relative.
  if (!value.startsWith('/') || value.startsWith('//')) return false
  // Reject backslashes, whitespace, and control characters, which browsers may
  // normalize into an off-site target.
  if (value.includes('\\') || /\s/.test(value)) return false
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code < 0x20 || code === 0x7f) return false
  }
  return true
}

/**
 * After a successful login: navigate to the `redirect` query parameter when
 * it is a safe internal path, otherwise fall back to the home route.
 */
export function redirectAfterLogin(
  router: Router,
  route: Pick<RouteLocationNormalized, 'query'>,
): void {
  const redirect = route.query.redirect
  router.push(isSafeRedirectTarget(redirect) ? redirect : { name: 'home' })
}

/**
 * After a successful registration: navigate to the home route.
 */
export function redirectAfterRegister(router: Router): void {
  router.push({ name: 'home' })
}

/**
 * After a successful email verification: navigate to the home route after a
 * short delay so the user can read the success message.
 */
export function redirectAfterVerify(router: Router): void {
  setTimeout(() => {
    router.push({ name: 'home' })
  }, 2000)
}

/**
 * When the user's session has expired (401 / auth error): navigate to the
 * login route without a redirect parameter so they receive a clean login page.
 */
export function redirectOnSessionExpiry(router: Router): void {
  router.push({ name: 'login' })
}

/**
 * When the API responds with "Already authenticated": redirect the user away
 * from guest-only pages to the home route.
 */
export function redirectAlreadyAuthenticated(router: Router): void {
  router.push({ name: 'home' })
}
