import { type ComponentProps, useEffect, useImperativeHandle, useRef } from 'react'

const DIGITS = /^\s*\d+\s*$/
const DIGITS_AND_SPACES = /^[\d\s]*$/

type NumberInputProps = Omit<ComponentProps<'input'>, 'type' | 'inputMode'> & {
  /** Spaces may stand between the digits too ("12 000", "123 456"): only where the reader of the value drops them. */
  spaces?: boolean
}

/**
 * A text box for a whole number: a letter, a sign or a dot does not get in, typed or pasted (owner, 2026-12-19).
 *
 * The whole insertion is refused, never cleaned: "12.5" cleaned would be 125 runes. The browser's own beforeinput event,
 * because React's onBeforeInput misses a paste in some browsers. A few phone keyboards cannot be refused, so whoever
 * reads the value still checks it.
 */
export function NumberInput({ ref, spaces = false, ...props }: NumberInputProps) {
  const input = useRef<HTMLInputElement>(null)
  // No dependencies: a ref from react-hook-form is a new function on every render.
  useImperativeHandle(ref, () => input.current as HTMLInputElement)

  useEffect(() => {
    const box = input.current
    const allowed = spaces ? DIGITS_AND_SPACES : DIGITS
    const refuse = (event: InputEvent) => {
      // No data: a deletion, an undo, Enter.
      if (event.data && !allowed.test(event.data)) event.preventDefault()
    }
    box?.addEventListener('beforeinput', refuse)
    return () => box?.removeEventListener('beforeinput', refuse)
  }, [spaces])

  return <input ref={input} type="text" inputMode="numeric" {...props} />
}
