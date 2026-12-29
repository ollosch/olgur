/** Shared popup placement constants and viewport clamping for Rule popups. */
export const POPUP_MAX_WIDTH = 320
export const POPUP_MARGIN = 16
export const POPUP_HEIGHT_ESTIMATE = 260

export interface PopupAnchorRect {
  left: number
  top: number
  bottom: number
}

export interface PopupViewport {
  width: number
  height: number
}

export interface PopupPlacement {
  x: number
  y: number
  above: boolean
}

/**
 * Pure popup placement: clamp horizontally inside the viewport and flip above
 * the anchor when the estimated popup height would overflow below it.
 */
export function computePopupPlacement(
  anchor: PopupAnchorRect,
  viewport: PopupViewport,
): PopupPlacement {
  let x = anchor.left
  if (x + POPUP_MAX_WIDTH > viewport.width - POPUP_MARGIN) {
    x = Math.max(8, viewport.width - POPUP_MAX_WIDTH - POPUP_MARGIN)
  }
  const above = anchor.bottom + POPUP_HEIGHT_ESTIMATE > viewport.height
  return {
    x,
    y: above ? anchor.top - 6 : anchor.bottom + 6,
    above,
  }
}
