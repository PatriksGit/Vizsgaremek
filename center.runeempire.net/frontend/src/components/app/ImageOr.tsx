import { type ComponentProps, type ReactNode, useState } from 'react'

type ImageOrProps = Omit<ComponentProps<'img'>, 'src' | 'onError'> & {
  src: string | null | undefined
  fallback?: ReactNode
}

/**
 * An image that may be missing: without an address, or when the file does not load, `fallback` (nothing by default) stands
 * in its place, never the browser's broken-image mark. A corrected address is tried again.
 */
export function ImageOr({ src, fallback = null, ...img }: ImageOrProps) {
  /** The address that failed. */
  const [broken, setBroken] = useState<string | null>(null)
  if (!src || src === broken) return fallback
  return <img src={src} onError={() => setBroken(src)} {...img} />
}
