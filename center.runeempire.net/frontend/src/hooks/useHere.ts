import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

/**
 * The page the visitor is on: its location key, null once the component is gone. Read it before a request and
 * compare after: an answer that arrives after they moved on must not pull them back (react-router's navigate()
 * still works from an unmounted component).
 */
export function useHere() {
  const { key } = useLocation()
  const here = useRef<string | null>(key)
  useEffect(() => {
    here.current = key
    return () => {
      here.current = null
    }
  }, [key])
  return here
}
