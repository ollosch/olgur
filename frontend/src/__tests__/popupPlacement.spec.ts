import { describe, expect, it } from 'vitest'
import { computePopupPlacement, POPUP_MAX_WIDTH, POPUP_MARGIN } from '@/lib/popupPlacement'

describe('computePopupPlacement', () => {
  it('places a popup below an anchor that fits in the viewport', () => {
    expect(
      computePopupPlacement(
        { left: 40, top: 100, bottom: 140 },
        { width: 1280, height: 900 },
      ),
    ).toEqual({ x: 40, y: 146, above: false })
  })

  it('clamps horizontally at the right viewport margin', () => {
    expect(
      computePopupPlacement(
        { left: 1250, top: 100, bottom: 140 },
        { width: 1280, height: 900 },
      ),
    ).toEqual({
      x: Math.max(8, 1280 - POPUP_MAX_WIDTH - POPUP_MARGIN),
      y: 146,
      above: false,
    })
  })

  it('flips above the anchor when the estimated height overflows below', () => {
    expect(
      computePopupPlacement(
        { left: 40, top: 700, bottom: 740 },
        { width: 1280, height: 768 },
      ),
    ).toEqual({ x: 40, y: 694, above: true })
  })
})
