export const TWO_D6_MIN = 2
export const TWO_D6_MAX = 12
export const TWO_D6_TOTAL = 36

export interface TwoD6Outcome {
  sum: number
  count: number
}

/** Distribution of two six-sided dice for sums 2..12. */
export function twoD6Distribution(): TwoD6Outcome[] {
  const counts = new Map<number, number>()
  for (let first = 1; first <= 6; first++) {
    for (let second = 1; second <= 6; second++) {
      const sum = first + second
      counts.set(sum, (counts.get(sum) ?? 0) + 1)
    }
  }

  const outcomes: TwoD6Outcome[] = []
  for (let sum = TWO_D6_MIN; sum <= TWO_D6_MAX; sum++) {
    outcomes.push({ sum, count: counts.get(sum) ?? 0 })
  }
  return outcomes
}

/** Raw probability P(2d6 <= target) in [0, 1]. */
export function twoD6ProbabilityAtMost(target: number): number {
  if (target < TWO_D6_MIN) return 0
  if (target >= TWO_D6_MAX) return 1

  let favorable = 0
  for (const outcome of twoD6Distribution()) {
    if (outcome.sum <= target) favorable += outcome.count
  }
  return favorable / TWO_D6_TOTAL
}

/** Percentage with at most one decimal; whole results drop ".0". */
export function formatProbability(probability: number): string {
  const percent = Math.round(probability * 1000) / 10
  return `${Number.isInteger(percent) ? percent.toFixed(0) : percent.toFixed(1)}%`
}
