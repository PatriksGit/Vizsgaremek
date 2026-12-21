/*
 * The prefix image's trim before the upload (spec 2026-11-30): the game cuts a glyph's empty columns away, the
 * browser does not, so a transparent margin would show as a gap before the player's name in RankPreview. Two
 * halves: the pure box finder (unit-tested) and the canvas step around it (jsdom has no canvas: checked in a real
 * browser). A file of its own, so a test can replace trimmedPng while rankImages.ts still calls it.
 */

/** RGBA pixel rows, as a canvas's ImageData holds them. */
type Pixels = { width: number; height: number; data: Uint8ClampedArray }

export type Box = { x: number; y: number; width: number; height: number }

/** The smallest box holding every pixel whose alpha is above 0; null when the whole image is transparent. */
export function trimTransparent({ width, height, data }: Pixels): Box | null {
  let top = -1
  let bottom = -1
  let left = width
  let right = -1

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] === 0) continue
      if (top < 0) top = y
      bottom = y
      if (x < left) left = x
      if (x > right) right = x
    }
  }

  if (top < 0) return null
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

function context2d(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No 2D canvas.')
  return context
}

/**
 * The picked PNG cut to its drawing, under the same name: the same File when nothing needs cutting, null when no
 * pixel is left. May reject with anything (a picture the browser cannot decode, toBlob giving nothing): the caller
 * says it in its own words.
 */
export async function trimmedPng(file: File): Promise<File | null> {
  // The pixels as stored: no colour-space change, no premultiplied alpha.
  const bitmap = await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  try {
    const { width, height } = bitmap
    const full = document.createElement('canvas')
    full.width = width
    full.height = height
    const context = context2d(full)
    context.drawImage(bitmap, 0, 0)
    const pixels = context.getImageData(0, 0, width, height)

    const box = trimTransparent(pixels)
    if (!box) return null
    if (box.width === width && box.height === height) return file

    const cut = document.createElement('canvas')
    cut.width = box.width
    cut.height = box.height
    // The pixels themselves, moved so the box's corner lands at 0,0 (the rest falls outside and is dropped).
    context2d(cut).putImageData(pixels, -box.x, -box.y)
    const blob = await new Promise<Blob | null>((resolve) => cut.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('The canvas gave no PNG.')
    return new File([blob], file.name, { type: 'image/png' })
  } finally {
    bitmap.close()
  }
}
