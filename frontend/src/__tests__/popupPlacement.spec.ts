import { describe, expect, it } from 'vitest'
import {
  computeFloatingPlacement,
  computePopupPlacement,
  POPUP_MAX_WIDTH,
  POPUP_MARGIN,
} from '@/lib/popupPlacement'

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

describe('computeFloatingPlacement', () => {
  it('caps width and clamps inside a narrow viewport', () => {
    expect(
      computeFloatingPlacement(
        { left: 300, top: 40, bottom: 72 },
        { width: 320, height: 640 },
        { width: 288, heightEstimate: 384 },
      ),
    ).toEqual({ x: 16, y: 78, above: false, width: 288, maxHeight: 384 })
  })

  it('shrinks the overlay width when the viewport is narrower than it', () => {
    expect(
      computeFloatingPlacement(
        { left: 80, top: 40, bottom: 72 },
        { width: 260, height: 640 },
        { width: 288, heightEstimate: 384 },
      ),
    ).toMatchObject({ x: 8, width: 244 })
  })

  it('flips above and caps max height to the available space', () => {
    expect(
      computeFloatingPlacement(
        { left: 40, top: 500, bottom: 532 },
        { width: 800, height: 600 },
        { width: 288, heightEstimate: 384 },
      ),
    ).toEqual({ x: 40, y: 494, above: true, width: 288, maxHeight: 384 })
  })
})
