/**
 * The prefix trim's pure half: the box of the pixels that are not fully
 * transparent, which the canvas then cuts out before the upload (the game
 * trims a glyph's empty columns, the browser does not).
 */
import { expect, it } from 'vitest'

import { trimTransparent } from '@/features/management/ranks/trimTransparent'

/** A width x height image, fully transparent, with the given pixels set to this alpha. */
function image(width: number, height: number, opaque: Array<[number, number]> = [], alpha = 255) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (const [x, y] of opaque) data[(y * width + x) * 4 + 3] = alpha
  return { width, height, data }
}

function block(left: number, top: number, width: number, height: number) {
  const pixels: Array<[number, number]> = []
  for (let y = top; y < top + height; y += 1) for (let x = left; x < left + width; x += 1) pixels.push([x, y])
  return pixels
}

it('finds an opaque block inside a transparent margin', () => {
  expect(trimTransparent(image(10, 8, block(3, 2, 4, 3)))).toEqual({ x: 3, y: 2, width: 4, height: 3 })
})

it('keeps a single pixel in a corner', () => {
  expect(trimTransparent(image(10, 8, [[9, 7]]))).toEqual({ x: 9, y: 7, width: 1, height: 1 })
  expect(trimTransparent(image(10, 8, [[0, 0]]))).toEqual({ x: 0, y: 0, width: 1, height: 1 })
})

it('a full image keeps the whole box', () => {
  expect(trimTransparent(image(5, 4, block(0, 0, 5, 4)))).toEqual({ x: 0, y: 0, width: 5, height: 4 })
})

it('an alpha of 1 counts as drawn', () => {
  expect(trimTransparent(image(6, 6, [[2, 4]], 1))).toEqual({ x: 2, y: 4, width: 1, height: 1 })
})

it('a fully transparent image has nothing left', () => {
  expect(trimTransparent(image(6, 6))).toBeNull()
})
