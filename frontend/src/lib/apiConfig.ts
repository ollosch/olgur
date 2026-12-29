/**
 * Single source of truth for the frontend API and CSRF cookie URLs.
 *
 * Production builds require both env vars to be absolute http(s) URLs and
 * reject mixed-content configurations. Development and test builds fall back
 * to localhost so the app and test suite can run without a local env file.
 */

export const DEV_API_BASE_URL = 'http://localhost/api'
export const DEV_CSRF_COOKIE_URL = 'http://localhost/sanctum/csrf-cookie'

export interface ApiConfigInput {
  apiBaseUrl?: string
  cookieUrl?: string
  production?: boolean
}

export interface ApiConfig {
  apiBaseUrl: string
  csrfCookieUrl: string
}

export function normalizeApiBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

function parseHttpUrl(name: string, value: string): URL {
  const trimmed = value.trim()
  if (trimmed === '') {
    throw new Error(`${name} must be a non-empty absolute http(s) URL.`)
  }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new Error(`${name} must be an absolute http(s) URL (got "${value}").`)
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${name} must use http or https (got "${url.protocol}").`)
  }

  return url
}

export function resolveApiConfig(input: ApiConfigInput = {}): ApiConfig {
  const production = input.production ?? false

  const rawApiBaseUrl = input.apiBaseUrl?.trim() ?? ''
  let apiBaseUrl: string
  let apiUrl: URL
  if (rawApiBaseUrl === '') {
    if (production) {
      throw new Error(
        'VITE_API_BASE_URL is required in production and must be an absolute http(s) URL.',
      )
    }
    apiBaseUrl = DEV_API_BASE_URL
    apiUrl = parseHttpUrl('VITE_API_BASE_URL', apiBaseUrl)
  } else {
    apiUrl = parseHttpUrl('VITE_API_BASE_URL', rawApiBaseUrl)
    apiBaseUrl = normalizeApiBaseUrl(rawApiBaseUrl)
  }

  const rawCookieUrl = input.cookieUrl?.trim() ?? ''
  let csrfCookieUrl: string
  if (rawCookieUrl === '') {
    if (production) {
      throw new Error(
        'VITE_COOKIE_URL is required in production and must be an absolute http(s) URL.',
      )
    }
    csrfCookieUrl = DEV_CSRF_COOKIE_URL
  } else {
    csrfCookieUrl = rawCookieUrl
  }

  const cookieUrl = parseHttpUrl('VITE_COOKIE_URL', csrfCookieUrl)
  if (apiUrl.protocol === 'https:' && cookieUrl.protocol === 'http:') {
    throw new Error(
      'VITE_COOKIE_URL must not use http when VITE_API_BASE_URL uses https (mixed content).',
    )
  }

  return { apiBaseUrl, csrfCookieUrl }
}

const config = resolveApiConfig({
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL,
  cookieUrl: import.meta.env.VITE_COOKIE_URL,
  production: import.meta.env.PROD,
})

export const API_BASE_URL = config.apiBaseUrl
export const CSRF_COOKIE_URL = config.csrfCookieUrl
