import { useEffect, useState } from 'react'

/** How long a search box waits after the last keystroke before it writes the address (the Játékosok pages, the Napló). */
const DEBOUNCE_MS = 250

/**
 * A search box whose text lives in the address (?q=): the text is written 250 ms after typing pauses, and the box follows an
 * address change it did not write itself (the menu's link, Back). `asked` is the address's current text; `write` puts a
 * new one into the address and must keep its identity while the address stays (wrap it in useCallback on setParams) -- why:
 * a new function every render would restart the wait on every render.
 *
 * `followed` is the text last seen in the address, `written` the one the box last wrote -- why not compare with the box's
 * text: a key pressed while the box's own write is on its way would be undone.
 */
export function useAddressText(asked: string, write: (text: string) => void) {
  const [text, setText] = useState(asked)
  const query = text.trim()
  const [followed, setFollowed] = useState(asked)
  const [written, setWritten] = useState(asked)
  if (asked !== followed) {
    setFollowed(asked)
    if (asked !== written) {
      setWritten(asked)
      setText(asked)
    }
  }

  useEffect(() => {
    if (query === asked) return
    const timer = setTimeout(() => {
      setWritten(query)
      write(query)
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [query, asked, write])

  return { text, setText, query }
}
