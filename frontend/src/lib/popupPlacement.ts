/** Shared popup placement constants and viewport clamping for Rule popups. */
export const POPUP_MAX_WIDTH = 320
export const POPUP_MARGIN = 16
export const POPUP_HEIGHT_ESTIMATE = 260
const POPUP_MIN_MARGIN = 8
const POPUP_GAP = 6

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

export interface FloatingPlacementOptions {
  width: number
  heightEstimate: number
  margin?: number
  minMargin?: number
  gap?: number
}

export interface FloatingPlacement extends PopupPlacement {
  width: number
  maxHeight: number
}

/**
 * Shared anchored-overlay placement: clamp horizontally inside the viewport,
 * cap the overlay width to the viewport, and flip above the anchor when the
 * estimated height would overflow below it.
 */
export function computeFloatingPlacement(
  anchor: PopupAnchorRect,
  viewport: PopupViewport,
  options: FloatingPlacementOptions,
): FloatingPlacement {
  const margin = options.margin ?? POPUP_MARGIN
  const minMargin = options.minMargin ?? POPUP_MIN_MARGIN
  const gap = options.gap ?? POPUP_GAP
  const width = Math.min(options.width, Math.max(0, viewport.width - minMargin * 2))

  let x = anchor.left
  if (x + width > viewport.width - margin) {
    x = viewport.width - width - margin
  }
  x = Math.max(minMargin, x)

  const above = anchor.bottom + options.heightEstimate > viewport.height
  const y = above ? anchor.top - gap : anchor.bottom + gap
  const availableHeight = above
    ? Math.max(0, anchor.top - gap - minMargin)
    : Math.max(0, viewport.height - anchor.bottom - gap - minMargin)

  return {
    x,
    y,
    above,
    width,
    maxHeight: Math.min(options.heightEstimate, availableHeight),
  }
}

/**
 * Pure popup placement: clamp horizontally inside the viewport and flip above
 * the anchor when the estimated popup height would overflow below it.
 */
export function computePopupPlacement(
  anchor: PopupAnchorRect,
  viewport: PopupViewport,
): PopupPlacement {
  const { x, y, above } = computeFloatingPlacement(anchor, viewport, {
    width: POPUP_MAX_WIDTH,
    heightEstimate: POPUP_HEIGHT_ESTIMATE,
    gap: POPUP_GAP,
  })
  return { x, y, above }
}
