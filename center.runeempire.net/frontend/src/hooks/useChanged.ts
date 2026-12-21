import { useState } from 'react'

/** True from the moment `value` first changes, so the new one can light up; the value shown first does not. */
export function useChanged<T>(value: T): boolean {
  const [last, setLast] = useState({ value, changed: false })
  if (!Object.is(last.value, value)) setLast({ value, changed: true })
  return last.changed
}
