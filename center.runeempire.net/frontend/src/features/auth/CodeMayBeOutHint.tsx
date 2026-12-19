import { dismissError } from '@/lib/toastError'

import { linkButtonClass } from './styles'

type CodeMayBeOutHintProps = {
  /** The address the cooldown's 429 came for; null: no hint. */
  offeredFor: string | null
  /** The address in the field now. */
  typed: string
  onEnter: (email: string) => void
}

/**
 * "Már megkaptad a kódot? Írd be" after the cooldown's 429 (a code went to this address a moment ago): shown only while
 * the typed address is the one it came for. Under the button, so the fields keep their place.
 */
export function CodeMayBeOutHint({ offeredFor, typed, onEnter }: CodeMayBeOutHintProps) {
  if (offeredFor === null || offeredFor !== typed.trim().toLowerCase()) return null

  const enter = () => {
    dismissError()
    onEnter(offeredFor)
  }

  return (
    <p className="text-center text-sm text-muted-foreground">
      Már megkaptad a kódot?{' '}
      <button type="button" onClick={enter} className={linkButtonClass}>
        Írd be
      </button>
    </p>
  )
}
