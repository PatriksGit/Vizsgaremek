import type { CSSProperties } from 'react'

import type { RankPrice } from './api'

/**
 * A duration's real per-day saving against the shortest duration, in whole
 * percent; 0 when there is none (a permanent rank has one price and no days). Computed from the prices, never typed in
 * (owner, 2026-11-17: "adjustable later"), so changing a longer duration's
 * price in the management section moves the badge with it and it can never lie.
 */
export function discountPercent(prices: RankPrice[], days: number | null): number {
  const shortest = prices[0] // the API lists the durations shortest first
  const chosen = prices.find((option) => option.days === days)
  if (!shortest?.days || !chosen?.days || shortest.runes <= 0 || chosen.days === shortest.days) return 0

  const saving = 1 - chosen.runes / chosen.days / (shortest.runes / shortest.days)
  return Math.max(0, Math.round(saving * 100))
}

/** A colour as the backend takes it: #RRGGBB (also the rank editor's check). */
export const HEX_COLOR = /^#[0-9a-f]{6}$/i
const DARK_TEXT = '#14110d'

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * A card's accent (owner, 2026-11-17): the rank's LuckPerms colour as --c, and
 * --on-c, whichever of white or near-black reads better on it. Without a
 * usable colour, the site gold. Only a #rrggbb value gets into the style.
 */
export function accentVars(color: string | null): CSSProperties {
  if (!color || !HEX_COLOR.test(color))
    return {
      '--c': 'var(--primary)',
      '--on-c': 'var(--primary-foreground)',
    } as CSSProperties

  const lum = luminance(color)
  const onWhite = 1.05 / (lum + 0.05)
  const onDark = (lum + 0.05) / (luminance(DARK_TEXT) + 0.05)
  return {
    '--c': color,
    '--on-c': onWhite >= onDark ? '#ffffff' : DARK_TEXT,
  } as CSSProperties
}
