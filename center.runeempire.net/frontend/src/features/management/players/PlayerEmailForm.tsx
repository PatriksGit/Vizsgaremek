import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { toast } from 'sonner'

import { fieldLabelClass } from '@/components/app/fieldText'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { ConfirmDialog } from '@/features/management/shared/dialogs'
import { goldButtonClass, inputClass, secondaryButtonClass } from '@/features/management/shared/look'
import { useHere } from '@/hooks/useHere'
import { ApiError } from '@/lib/api'
import { toastError } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { useChangePlayerEmail, type ManagementPlayer } from './playersApi'

/**
 * The e-mail row's form, opened by its Módosítás: "Új e-mail-cím" + Mentés, then "Biztosan átírod?"; a refusal (taken,
 * invalid, the same) shows under the field. `id` is what the button's aria-controls names; `onDone` closes the form.
 */
export function PlayerEmailForm({ id, player, onDone }: { id: string; player: ManagementPlayer; onDone: () => void }) {
  const change = useChangePlayerEmail(player.name)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const email = value.trim().toLowerCase()
  const here = useHere()
  const fieldId = `${id}-field`
  const errorId = `${id}-error`
  const form = useRef<HTMLFormElement>(null)

  // The field opens under the row: on a phone the keyboard may cover it, so bring it into view.
  useEffect(() => {
    form.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  /**
   * Escape closes the field and discards what was typed (no leave warning is wanted). The confirmation dialog is
   * portalled but its events still bubble through React to this form: it handles its own Escape, so ignore those.
   */
  function closeOnEscape(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== 'Escape' || event.defaultPrevented || confirming) return
    onDone()
  }

  function ask(event: FormEvent) {
    event.preventDefault()
    if (!email) {
      setError('Add meg az új e-mail-címet.')
      return
    }
    setError(null)
    setConfirming(true)
  }

  // Awaited, not mutate()'s callbacks: those never run once the manager has gone Back, and a failure would stay unsaid.
  async function save() {
    try {
      await change.mutateAsync(email)
      setConfirming(false)
      toast.success('E-mail-cím átírva.')
      onDone()
    } catch (failure) {
      setConfirming(false)
      const refused = failure instanceof ApiError && failure.fieldErrors.email
      if (refused && here.current !== null) setError(refused)
      else toastError(failure)
    }
  }

  return (
    <form id={id} ref={form} onSubmit={ask} onKeyDown={closeOnEscape} noValidate className="drop-in flex flex-col gap-2 px-5 pb-3.5 sm:pb-7">
      <label htmlFor={fieldId} className={fieldLabelClass}>
        Új e-mail-cím
      </label>
      {/* The error's line has its room under the field: between it and the buttons on a phone, under the row from sm. */}
      <div className="flex flex-col gap-7 sm:flex-row sm:gap-2">
        <div className="flex flex-1 flex-col gap-2">
          <input
            id={fieldId}
            type="email"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              // What was said about the address before this edit is out of date.
              setError(null)
            }}
            disabled={player.protected}
            autoFocus
            autoComplete="off"
            placeholder="pl. peldaemail@gmail.com"
            aria-invalid={error !== null}
            aria-describedby={error ? errorId : undefined}
            className={inputClass}
          />
          <FieldError id={errorId}>{error}</FieldError>
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={player.protected} className={cn(goldButtonClass, 'flex-1')}>
            Mentés
          </Button>
          <Button type="button" variant="outline" onClick={onDone} className={cn(secondaryButtonClass, 'flex-1')}>
            Mégse
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={
          <>
            Biztosan átírod az <span className="whitespace-nowrap">e-mail-címet?</span>
          </>
        }
        description={`${player.name}: ${player.email ?? 'nincs'} → ${email}`}
        action="Átírás"
        pending={change.isPending}
        onConfirm={save}
      />
    </form>
  )
}
