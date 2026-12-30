export const PANEL_MIN_WIDTH = 150
export const CENTER_MIN_WIDTH = 100
export const LEFT_PANEL_MAX_WIDTH = 480
export const RIGHT_PANEL_MAX_WIDTH = 800
export const LEFT_PANEL_DEFAULT_WIDTH = 288
export const RIGHT_PANEL_DEFAULT_WIDTH = 500
export const LEFT_OVERLAY_MAX_VIEWPORT_FRACTION = 0.9

export interface PanelWidthBounds {
  min: number
  max: number
}

export interface PanelWidthInput {
  viewportWidth: number
  leftWidth: number
  leftDocked: boolean
  rightDocked: boolean
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max))
}

/**
 * Effective width bounds for the docked left and right reader panels.
 *
 * Docked panels share the viewport with the center content: left/right minimum
 * 150px and center minimum 100px. The left panel is clamped first (reserving
 * the right panel's minimum when both are docked) and the right panel takes the
 * remaining width so the center never drops below 100px. When even both minima
 * plus the center cannot fit, the remaining space is split evenly so the center
 * minimum still holds. Overlay and modal surfaces do not consume center width
 * and use their own bounds.
 */
export function resolvePanelWidths(input: PanelWidthInput): {
  left: PanelWidthBounds
  right: PanelWidthBounds
} {
  const available = Math.max(0, input.viewportWidth - CENTER_MIN_WIDTH)
  const soloMin = Math.min(PANEL_MIN_WIDTH, available)
  const solo = (maxWidth: number): PanelWidthBounds => ({
    min: soloMin,
    max: Math.min(maxWidth, available),
  })

  if (!input.leftDocked || !input.rightDocked) {
    return { left: solo(LEFT_PANEL_MAX_WIDTH), right: solo(RIGHT_PANEL_MAX_WIDTH) }
  }

  if (available < PANEL_MIN_WIDTH * 2) {
    const leftShare = Math.floor(available / 2)
    return {
      left: { min: leftShare, max: leftShare },
      right: { min: available - leftShare, max: available - leftShare },
    }
  }

  const left: PanelWidthBounds = {
    min: PANEL_MIN_WIDTH,
    max: Math.min(LEFT_PANEL_MAX_WIDTH, available - PANEL_MIN_WIDTH),
  }
  const leftDisplay = clamp(input.leftWidth, left.min, left.max)
  const right: PanelWidthBounds = {
    min: PANEL_MIN_WIDTH,
    max: Math.min(RIGHT_PANEL_MAX_WIDTH, available - leftDisplay),
  }
  return { left, right }
}

/** Overlay surfaces float over the reader content and do not consume center width. */
export function resolveLeftOverlayBounds(viewportWidth: number): PanelWidthBounds {
  const max = Math.min(
    LEFT_PANEL_MAX_WIDTH,
    Math.round(Math.max(0, viewportWidth) * LEFT_OVERLAY_MAX_VIEWPORT_FRACTION),
  )
  return { min: Math.min(PANEL_MIN_WIDTH, max), max }
}
