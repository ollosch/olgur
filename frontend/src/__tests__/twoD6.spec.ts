import { describe, it, expect } from 'vitest'
import {
  TWO_D6_MAX,
  TWO_D6_MIN,
  TWO_D6_TOTAL,
  formatProbability,
  twoD6Distribution,
  twoD6ProbabilityAtMost,
} from '@/lib/twoD6'

describe('2d6 distribution and probability', () => {
  it('returns the sum counts for 2..12 with a total of 36', () => {
    const distribution = twoD6Distribution()
    expect(TWO_D6_MIN).toBe(2)
    expect(TWO_D6_MAX).toBe(12)
    expect(TWO_D6_TOTAL).toBe(36)
    expect(distribution.map((outcome) => outcome.sum)).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ])
    expect(distribution.map((outcome) => outcome.count)).toEqual([
      1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1,
    ])
    expect(distribution.reduce((total, outcome) => total + outcome.count, 0)).toBe(TWO_D6_TOTAL)
  })

  it('computes P(2d6 <= target) and handles targets outside the 2d6 range', () => {
    expect(twoD6ProbabilityAtMost(-5)).toBe(0)
    expect(twoD6ProbabilityAtMost(0)).toBe(0)
    expect(twoD6ProbabilityAtMost(1)).toBe(0)
    expect(twoD6ProbabilityAtMost(2)).toBeCloseTo(1 / 36)
    expect(twoD6ProbabilityAtMost(4)).toBeCloseTo(6 / 36)
    expect(twoD6ProbabilityAtMost(5)).toBeCloseTo(10 / 36)
    expect(twoD6ProbabilityAtMost(7)).toBeCloseTo(21 / 36)
    expect(twoD6ProbabilityAtMost(8)).toBeCloseTo(26 / 36)
    expect(twoD6ProbabilityAtMost(10)).toBeCloseTo(33 / 36)
    expect(twoD6ProbabilityAtMost(12)).toBe(1)
    expect(twoD6ProbabilityAtMost(13)).toBe(1)
    expect(twoD6ProbabilityAtMost(100)).toBe(1)
  })

  it('formats raw probabilities as percentages', () => {
    expect(formatProbability(0)).toBe('0%')
    expect(formatProbability(1)).toBe('100%')
    expect(formatProbability(1 / 36)).toBe('2.8%')
    expect(formatProbability(3 / 36)).toBe('8.3%')
    expect(formatProbability(6 / 36)).toBe('16.7%')
    expect(formatProbability(26 / 36)).toBe('72.2%')
    expect(formatProbability(33 / 36)).toBe('91.7%')
  })
})
