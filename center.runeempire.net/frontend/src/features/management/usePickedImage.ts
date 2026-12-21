import { useEffect, useRef, useState } from 'react'

import { formMessage } from '@/lib/api'

import { Refusal } from './rankImages'

type Picked = { file: File; url: string }

/**
 * One image picked for the create form: the checked file with a local preview, the refusal's text, the pick handler
 * and the clear of "Eltávolítás". A refusal keeps the earlier pick; a replaced, cleared or unmounted preview URL is revoked.
 */
export function usePickedImage(check: (file: File) => File | Promise<File>) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const [error, setError] = useState<string | null>(null)
  // A check on its way holds Létrehozás back: the POST would leave the picked file out.
  const [checking, setChecking] = useState(false)
  // Only the latest pick counts: a slow prefix check must not overwrite a newer pick.
  const latest = useRef(0)

  // A check that ends after the page is gone no longer counts: it would make an object URL nothing revokes.
  useEffect(
    () => () => {
      latest.current += 1
    },
    [],
  )

  useEffect(() => {
    const url = picked?.url
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [picked?.url])

  async function pick(file: File) {
    const mine = ++latest.current
    setError(null)
    setChecking(true)
    try {
      const ready = await check(file)
      if (mine === latest.current) setPicked({ file: ready, url: URL.createObjectURL(ready) })
    } catch (refusal) {
      if (mine === latest.current) setError(refusal instanceof Refusal ? refusal.message : formMessage(refusal))
    } finally {
      if (mine === latest.current) setChecking(false)
    }
  }

  /** "Eltávolítás": the tile is empty again, and a check still on its way for an earlier pick no longer counts. */
  function clear() {
    latest.current += 1
    setError(null)
    setChecking(false)
    setPicked(null)
  }

  return { picked, error, checking, setError, pick, clear }
}
