/** Format a signed number with an explicit leading `+` for positive values. */
export function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : `${value}`
}

/** Remove empty/duplicate strings while preserving first-seen order. */
export function dedupeStrings(values: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    if (value !== '' && !seen.has(value)) {
      seen.add(value)
      result.push(value)
    }
  }
  return result
}
