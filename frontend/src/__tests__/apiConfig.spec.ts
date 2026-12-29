import { describe, it, expect, afterEach, vi } from 'vitest'

import { resolveApiConfig } from '@/lib/apiConfig'

describe('resolveApiConfig', () => {
  it('trims trailing slashes from the API base URL', () => {
    const config = resolveApiConfig({
      apiBaseUrl: 'https://api.example.test/api///',
      cookieUrl: 'https://api.example.test/sanctum/csrf-cookie',
    })

    expect(config.apiBaseUrl).toBe('https://api.example.test/api')
  })

  it('trims surrounding whitespace from configured URLs', () => {
    const config = resolveApiConfig({
      apiBaseUrl: '  https://api.example.test/api/  ',
      cookieUrl: '  https://api.example.test/sanctum/csrf-cookie  ',
    })

    expect(config.apiBaseUrl).toBe('https://api.example.test/api')
    expect(config.csrfCookieUrl).toBe('https://api.example.test/sanctum/csrf-cookie')
  })

  it('uses localhost fallbacks outside production when env is absent', () => {
    const config = resolveApiConfig({ production: false })

    expect(config.apiBaseUrl).toBe('http://localhost/api')
    expect(config.csrfCookieUrl).toBe('http://localhost/sanctum/csrf-cookie')
  })

  it('uses configured URLs instead of localhost fallbacks when env is set', () => {
    const config = resolveApiConfig({
      apiBaseUrl: 'https://api.example.test/api',
      cookieUrl: 'https://api.example.test/sanctum/csrf-cookie',
      production: false,
    })

    expect(config.apiBaseUrl).toBe('https://api.example.test/api')
    expect(config.csrfCookieUrl).toBe('https://api.example.test/sanctum/csrf-cookie')
  })

  it('fails clearly in production when the API base URL is missing', () => {
    expect(() =>
      resolveApiConfig({
        cookieUrl: 'https://api.example.test/sanctum/csrf-cookie',
        production: true,
      }),
    ).toThrow(/VITE_API_BASE_URL/)
  })

  it('fails clearly in production when the CSRF cookie URL is missing', () => {
    expect(() =>
      resolveApiConfig({
        apiBaseUrl: 'https://api.example.test/api',
        production: true,
      }),
    ).toThrow(/VITE_COOKIE_URL/)
  })

  it('rejects a relative CSRF cookie URL', () => {
    expect(() =>
      resolveApiConfig({
        apiBaseUrl: 'https://api.example.test/api',
        cookieUrl: '/sanctum/csrf-cookie',
      }),
    ).toThrow(/VITE_COOKIE_URL/)
  })

  it('rejects a malformed CSRF cookie URL', () => {
    expect(() =>
      resolveApiConfig({
        apiBaseUrl: 'https://api.example.test/api',
        cookieUrl: 'not a url',
      }),
    ).toThrow(/VITE_COOKIE_URL/)
  })

  it('rejects non-http(s) CSRF cookie URL schemes', () => {
    expect(() =>
      resolveApiConfig({
        apiBaseUrl: 'https://api.example.test/api',
        cookieUrl: 'ftp://api.example.test/sanctum/csrf-cookie',
      }),
    ).toThrow(/VITE_COOKIE_URL/)
  })

  it('rejects non-http(s) or relative API base URLs', () => {
    expect(() =>
      resolveApiConfig({
        apiBaseUrl: '/api',
        cookieUrl: 'https://api.example.test/sanctum/csrf-cookie',
      }),
    ).toThrow(/VITE_API_BASE_URL/)

    expect(() =>
      resolveApiConfig({
        apiBaseUrl: 'ftp://api.example.test/api',
        cookieUrl: 'https://api.example.test/sanctum/csrf-cookie',
      }),
    ).toThrow(/VITE_API_BASE_URL/)
  })

  it('rejects an http cookie URL when the API base URL is https (mixed content)', () => {
    expect(() =>
      resolveApiConfig({
        apiBaseUrl: 'https://api.example.test/api',
        cookieUrl: 'http://api.example.test/sanctum/csrf-cookie',
      }),
    ).toThrow(/mixed content/i)
  })

  it('allows https cookie URLs with an https API base and http with http', () => {
    expect(
      resolveApiConfig({
        apiBaseUrl: 'https://api.example.test/api',
        cookieUrl: 'https://api.example.test/sanctum/csrf-cookie',
      }),
    ).toEqual({
      apiBaseUrl: 'https://api.example.test/api',
      csrfCookieUrl: 'https://api.example.test/sanctum/csrf-cookie',
    })

    expect(
      resolveApiConfig({
        apiBaseUrl: 'http://api.example.test/api',
        cookieUrl: 'http://api.example.test/sanctum/csrf-cookie',
      }),
    ).toEqual({
      apiBaseUrl: 'http://api.example.test/api',
      csrfCookieUrl: 'http://api.example.test/sanctum/csrf-cookie',
    })
  })
})

describe('apiConfig module constants', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('derives normalized constants from import.meta.env', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://env.example.test/api/')
    vi.stubEnv('VITE_COOKIE_URL', 'https://env.example.test/sanctum/csrf-cookie')
    vi.resetModules()

    const apiConfig = await import('@/lib/apiConfig')

    expect(apiConfig.API_BASE_URL).toBe('https://env.example.test/api')
    expect(apiConfig.CSRF_COOKIE_URL).toBe('https://env.example.test/sanctum/csrf-cookie')
  })
})
