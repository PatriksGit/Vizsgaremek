/**
 * Regression test (review 2026-12-18, second round, A14-1). The bug it guards against:
 * with a larger browser text size Tailwind's md (48rem) moves, useIsMobile (767 px) does not. Between the two
 * the hero's box is the phone's (w-21) while the figure drawn in it is the desktop's 150x250.
 *
 * Fakes only the edges: skinview3d (WebGL; jsdom has none) and matchMedia, which measures rem with the browser's text size
 * like a media query does.
 */
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { SkinFigure } from '@/features/home/SkinFigure'

const sizes = vi.hoisted(() => [] as [number, number][])

vi.mock('skinview3d', () => {
  class SkinViewer {
    controls = { enableZoom: true, enablePan: true }
    playerWrapper = { rotation: { y: 0 } }
    animation: unknown = null
    autoRotate = false
    autoRotateSpeed = 0
    constructor(options: { width: number; height: number }) {
      sizes.push([options.width, options.height])
    }
    loadSkin() {
      return new Promise<void>(() => {})
    }
    dispose() {}
  }
  class IdleAnimation {}
  return { SkinViewer, IdleAnimation }
})

const original = window.matchMedia

beforeEach(() => {
  sizes.length = 0
})

afterEach(() => {
  cleanup()
  window.matchMedia = original
})

/** A window of `width` px in a browser whose text size is `textSize` px: answers (max-width: Npx) and (width < Nrem). */
function browser(width: number, textSize: number) {
  window.matchMedia = ((query: string) => {
    const px = /^\(max-width: (\d+)px\)$/.exec(query)
    const rem = /^\(width < (\d+)rem\)$/.exec(query)
    return {
      matches: px ? width <= Number(px[1]) : rem ? width < Number(rem[1]) * textSize : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }
  }) as unknown as typeof window.matchMedia
  return { cssIsPhone: window.matchMedia('(width < 48rem)').matches }
}

async function drawnSize() {
  render(<SkinFigure name="Anna" />)
  await act(async () => {
    await vi.dynamicImportSettled()
  })
  return sizes.at(-1)
}

it('at a 20 px text size an 800 px window draws the phone figure, like the CSS around it', async () => {
  expect(browser(800, 20).cssIsPhone).toBe(true)
  expect(await drawnSize()).toEqual([84, 150])
})

it('at the usual 16 px the figure follows the CSS on both sides of md', async () => {
  expect(browser(800, 16).cssIsPhone).toBe(false)
  expect(await drawnSize()).toEqual([150, 250])
  cleanup()
  expect(browser(700, 16).cssIsPhone).toBe(true)
  expect(await drawnSize()).toEqual([84, 150])
})
