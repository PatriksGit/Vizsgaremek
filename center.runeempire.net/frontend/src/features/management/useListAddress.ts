import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

import { useAddressText } from '@/hooks/useAddressText'


/** The shortest text the backend searches for; a one-letter text asks without it (it would match too much). */
const MIN_SEARCH = 2

/**
 * The address of a Management list (the players, the Napló): its search box (?q=) and its filters, so Back, a bookmark or a
 * shared link shows the same list. `keys` are its parameters in the order they are written (a constant outside the
 * component); an empty value and the first page are left out. Any change but the page's own (`oldal`) starts on the first page.
 */
export function useListAddress<Key extends string>(keys: readonly Key[]) {
  const [params, setParams] = useSearchParams()
  const change = useCallback(
    (key: Key | 'q', value: string, options?: { replace: boolean }) =>
      setParams((current) => {
        const next = new URLSearchParams()
        for (const name of keys) {
          const kept = name === key ? value : name === 'oldal' ? null : current.get(name)
          if (kept && !(name === 'oldal' && kept === '1')) next.set(name, kept)
        }
        return next
      }, options),
    [keys, setParams],
  )
  // `change` is rebuilt for every address, so a filter picked while the text waits restarts the wait and is kept.
  const writeText = useCallback((text: string) => change('q', text, { replace: true }), [change])
  const asked = params.get('q') ?? ''
  const { text, setText, query } = useAddressText(asked, writeText)

  /** The box too, not only the address: text typed a moment ago would write itself back. */
  function clear() {
    setText('')
    setParams(new URLSearchParams())
  }

  const q = asked.trim().length < MIN_SEARCH ? '' : asked.trim()
  return { params, q, text, setText, query, change, clear }
}
