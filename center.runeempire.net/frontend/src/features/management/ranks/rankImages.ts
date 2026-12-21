/*
 * The browser's checks on a picked rank image, before any upload: the one home of them (both image fields of the
 * edit page and the create page's pickers). Each refusal is a Refusal carrying the backend's own text, so the field
 * shows it as is; the backend checks everything again.
 */
import { trimmedPng } from './trimTransparent'

/** The limits and texts the backend answers with, repeated so the form can refuse before the upload. */
export const GIF_MAX_BYTES = 5 * 1024 * 1024
export const PREFIX_MAX_BYTES = 64 * 1024
export const GIF_NOT_GIF = 'A banner csak GIF fájl lehet.'
export const GIF_TOO_BIG = 'A GIF legfeljebb 5 MB lehet.'
export const PREFIX_NOT_PNG = 'A prefix kép csak PNG fájl lehet.'
export const PREFIX_TOO_BIG = 'A prefix kép legfeljebb 64 KB lehet.'
export const PREFIX_EMPTY = 'A kép teljesen átlátszó, nincs mit feltölteni.'
export const PREFIX_UNREADABLE = 'A képet nem sikerült beolvasni.'

/** The browser's own refusal of a picked file, apart from a failed write: its message is shown as is. */
export class Refusal extends Error {}

/** Every PNG file starts with these 8 bytes. */
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** The banner GIF as picked, or a refusal: not a GIF, or over 5 MB. */
export function checkedGif(file: File): File {
  if (file.type !== 'image/gif') throw new Refusal(GIF_NOT_GIF)
  if (file.size > GIF_MAX_BYTES) throw new Refusal(GIF_TOO_BIG)
  return file
}

/** The file's first bytes. A FileReader, not Blob.arrayBuffer(): jsdom's Blob has none. */
function firstBytes(file: File, count: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file.slice(0, count))
  })
}

/**
 * The prefix image ready to upload: a real PNG (its type AND its first bytes: a JPEG renamed .png would decode and
 * come back from the canvas as an opaque PNG), cut to its drawing, at most 64 KB after the cut. Anything the browser
 * fails at is PREFIX_UNREADABLE, never the browser's own English text.
 */
export async function checkedPrefix(file: File): Promise<File> {
  if (file.type !== 'image/png') throw new Refusal(PREFIX_NOT_PNG)

  let head: Uint8Array
  try {
    head = await firstBytes(file, PNG_SIGNATURE.length)
  } catch {
    throw new Refusal(PREFIX_UNREADABLE)
  }
  if (!PNG_SIGNATURE.every((byte, index) => head[index] === byte)) throw new Refusal(PREFIX_NOT_PNG)

  let trimmed: File | null
  try {
    trimmed = await trimmedPng(file)
  } catch {
    throw new Refusal(PREFIX_UNREADABLE)
  }
  if (!trimmed) throw new Refusal(PREFIX_EMPTY)
  if (trimmed.size > PREFIX_MAX_BYTES) throw new Refusal(PREFIX_TOO_BIG)
  return trimmed
}
