import { describe, it, expect } from 'vitest'
import {
  TWO_D6_MAX,
  TWO_D6_MIN,
  TWO_D6_TOTAL,
  twoD6Distribution,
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

})
