/**
 * On a phone a finger that started on the hero's 3D figure could not scroll the page: the viewer's controls (three.js
 * OrbitControls) switch every touch gesture off on the canvas. Up and down belong to the page, sideways turns the figure.
 * jsdom has no WebGL and no gestures: the fake viewer sets the canvas as the real one does, and the test reads what is left.
 */
import { act, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { SkinFigure } from '@/features/home/SkinFigure'

vi.mock('skinview3d', () => ({
  IdleAnimation: class {},
  SkinViewer: class {
    controls = {}
    playerWrapper = { rotation: {} }
    constructor({ canvas }: { canvas: HTMLCanvasElement }) {
      canvas.style.touchAction = 'none'
    }
    loadSkin = async () => {}
    dispose() {}
  },
}))

it('a finger moving up or down on the figure scrolls the page', async () => {
  render(<SkinFigure name="Anna" />)
  await act(() => vi.dynamicImportSettled())

  const canvas = await screen.findByText((_, element) => element?.tagName === 'CANVAS')
  expect(canvas.style.touchAction).toBe('pan-y')
})
