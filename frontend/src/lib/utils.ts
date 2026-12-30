/** Shared panel screen-size breakpoint: large at >=1024px, small below it. */
export const BREAKPOINT_LG = 1024

/**
 * One responsive screen-size query shared by the left panel, right tool
 * surface, header trigger, and shortcuts, including fractional widths.
 */
export const SCREEN_LARGE_QUERY = `(width >= ${BREAKPOINT_LG}px)`

/** Debounce delay for search inputs in milliseconds */
export const SEARCH_DEBOUNCE_MS = 200

import type { ClassValue } from 'clsx'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function generateSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
}

/** Human-readable byte size, e.g. `formatBytes(1536)` → `1.5 KB`. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** i
  const rounded = i === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10
  return `${rounded} ${units[i]}`
}
