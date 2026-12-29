import { describe, it, expect, vi } from 'vitest'
import type { LocationQuery, Router } from 'vue-router'
import { redirectAfterLogin } from '@/lib/sessionNavigation'

function fakeRouter() {
  return { push: vi.fn() } as unknown as Router & { push: ReturnType<typeof vi.fn> }
}

function runRedirect(redirect: unknown) {
  const router = fakeRouter()
  const query = (redirect === undefined ? {} : { redirect }) as LocationQuery
  redirectAfterLogin(router, { query })
  return router.push
}

describe('redirectAfterLogin', () => {
  it('navigates to an accepted internal path with query string', () => {
    const push = runRedirect('/systems/abc?tab=1')
    expect(push).toHaveBeenCalledWith('/systems/abc?tab=1')
  })

  it.each([
    ['protocol-relative', '//evil.com'],
    ['absolute https URL', 'https://evil.com'],
    ['javascript scheme', 'javascript:alert(1)'],
    ['backslash trick', '/\\evil.com'],
    ['backslash inside path', '/systems\\evil.com'],
    ['control character', '/\t/evil.com'],
    ['empty string', ''],
    ['whitespace', '   '],
  ])('falls back to home for %s redirect', (_label, redirect) => {
    const push = runRedirect(redirect)
    expect(push).toHaveBeenCalledWith({ name: 'home' })
  })

  it('falls back to home for array redirect values', () => {
    const push = runRedirect(['/systems/abc', '//evil.com'])
    expect(push).toHaveBeenCalledWith({ name: 'home' })
  })

  it('falls back to home for missing redirect', () => {
    const push = runRedirect(undefined)
    expect(push).toHaveBeenCalledWith({ name: 'home' })
  })
})
