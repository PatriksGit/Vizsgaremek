import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useId, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ApiError } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import {
  confirmButtonClass,
  confirmDangerButtonClass,
  dialogClass,
  dialogCloseClass,
  dialogHeaderClass,
  dialogTitleClass,
  fieldLabelClass,
  goldButtonClass,
  hintClass,
  inputClass,
  secondaryButtonClass,
} from './look'
import { useChangePlayerRunes, type ManagementPlayer, type RuneChange } from './playersApi'
import { Segmented } from './ui'

/** The backend's limits for a rune change, repeated for the browser (the backend checks them again). */
const MAX_AMOUNT = 1_000_000
const MAX_REASON = 200

const AMOUNT_ERROR = 'Az összeg 1 és 1 000 000 közötti egész szám legyen.'

/** The two relative changes; there is no "set to" on purpose (the RunePoints contract: never an absolute value). */
const CHANGES: { value: RuneChange['change']; label: string }[] = [
  { value: 'credit', label: 'Jóváírás' },
  { value: 'debit', label: 'Levonás' },
]

/** A line under a field (its name as the backend's 422 names it), or the popup's own line (`form`). */
type Errors = Partial<Record<'change' | 'amount' | 'reason' | 'form', string>>

/**
 * The amount as typed: digits only (no sign, decimal point or exponent: Number() would take "1e3"), 1..1 000 000;
 * otherwise null. Digit groups may be split by spaces, as the site writes numbers ("12 000", or a value copied from
 * the Rúna tile, whose countFormat puts a no-break space U+00A0 or a narrow one U+202F between them).
 */
function parseAmount(text: string): number | null {
  const digits = text.trim().replace(/[ \u00A0\u202F]/g, '')
  if (!/^\d{1,7}$/.test(digits)) return null
  const amount = Number(digits)
  return amount >= 1 && amount <= MAX_AMOUNT ? amount : null
}

/** The reason's length as the backend counts it: characters (code points), not UTF-16 units (an emoji is one). */
const reasonLength = (reason: string) => Array.from(reason).length

/** A failure without the backend's answer: the change may well have landed (each send is a new change in RunePoints). */
const UNKNOWN_OUTCOME = 'Nem biztos, hogy a módosítás megtörtént. Nézd meg az egyenleget és a Naplót, mielőtt újra próbálod.'

/**
 * Where a refusal shows: "Nincs ennyi rúnája." (management.not_enough_runes) and a 422 field error under their field,
 * anything else the backend answered (a manager's account, 429, a server error) in the popup's own line. Every backend
 * error carries a code, so a failure without one (a timeout, a dropped connection, a proxy's 502-504, an answer that
 * could not be read) means the answer was lost, not that the change was refused: the popup's line says to look first.
 */
function refusal(failure: unknown): Errors {
  if (!(failure instanceof ApiError) || failure.code === null) return { form: UNKNOWN_OUTCOME }
  if (failure.code === 'management.not_enough_runes') return { amount: failure.message }
  const { change, amount, reason } = failure.fieldErrors
  if (change || amount || reason) return { change, amount, reason }
  return { form: failure.message }
}

/**
 * "Rúna módosítása" (the Rúna tile's pen): a popup in the same-IP popup's look, the player's name under its title. A
 * Jóváírás / Levonás switch, the amount and the reason, then "Biztosan módosítod a rúnákat?" over it. The form lives
 * inside the popup's content, so a closed and reopened popup starts empty.
 */
export function RuneChangeDialog({
  player,
  open,
  onOpenChange,
}: {
  player: ManagementPlayer
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* 460 px: the switch's two 190 px parts side by side. */}
      <DialogContent showCloseButton={false} className={cn(dialogClass, 'sm:max-w-115')}>
        <div className={dialogHeaderClass}>
          <div className="flex min-w-0 flex-col gap-1 py-1">
            <DialogTitle className={dialogTitleClass}>Rúna módosítása</DialogTitle>
            <DialogDescription className="text-[13px] wrap-anywhere text-muted-foreground">{player.name}</DialogDescription>
          </div>
          <DialogClose aria-label="Bezárás" title="Bezárás" className={dialogCloseClass}>
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" className="size-4.5" />
          </DialogClose>
        </div>
        <RuneChangeForm player={player} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

/**
 * The popup's body and footer. "Tovább" checks the fields here first (no request for a refused one), then asks. The
 * confirm sends once (the `sending` lock: isPending updates only after a render, so a double click would send twice and
 * write two Napló rows); a success closes both and the tile shows the answer's balance, a refusal closes only the
 * confirm and shows under its field in the still-open popup. After any failure the tile and Előzmények are asked again
 * (useChangePlayerRunes), so they show whether a change whose answer was lost landed.
 */
function RuneChangeForm({ player, onDone }: { player: ManagementPlayer; onDone: () => void }) {
  const change = useChangePlayerRunes(player.name)
  const id = useId()
  const [direction, setDirection] = useState<RuneChange['change']>('credit')
  const [amountText, setAmountText] = useState('')
  const [reasonText, setReasonText] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  // What the confirm shows and sends: the values checked at "Tovább" (kept while the confirm closes).
  const [asked, setAsked] = useState<RuneChange | null>(null)
  const [confirming, setConfirming] = useState(false)
  const sending = useRef(false)
  const reasonCount = reasonLength(reasonText.trim())
  const debit = asked?.change === 'debit'
  const verb = debit ? 'Levonás' : 'Jóváírás'

  function ask(event: FormEvent) {
    event.preventDefault()
    const amount = parseAmount(amountText)
    const reason = reasonText.trim()
    const found: Errors = {}
    if (amount === null) found.amount = AMOUNT_ERROR
    if (!reason) found.reason = 'Írd be az indokot.'
    else if (reasonLength(reason) > MAX_REASON) found.reason = 'Az indok legfeljebb 200 karakter lehet.'
    setErrors(found)
    if (amount === null || found.reason) return
    setAsked({ change: direction, amount, reason })
    setConfirming(true)
  }

  function send() {
    if (!asked || sending.current) return
    sending.current = true
    change.mutate(asked, {
      onSettled: () => {
        sending.current = false
      },
      onSuccess: () => {
        setConfirming(false)
        toast.success('Rúnák módosítva.')
        onDone()
      },
      onError: (failure) => {
        setConfirming(false)
        setErrors(refusal(failure))
      },
    })
  }

  const errorId = (field: keyof Errors) => `${id}-${field}-error`
  const counterId = `${id}-counter`

  return (
    <>
      <form onSubmit={ask} noValidate>
        <div className="flex flex-col gap-4.5 p-5">
          <div className="flex flex-col gap-1.5">
            <Segmented legend="Módosítás iránya" name={`${id}-change`} options={CHANGES} value={direction} onChange={setDirection} />
            <FieldError id={errorId('change')} message={errors.change} />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-amount`} className={fieldLabelClass}>
              Összeg
            </label>
            <div className="relative">
              <input
                id={`${id}-amount`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={amountText}
                onChange={(event) => setAmountText(event.target.value)}
                aria-invalid={errors.amount !== undefined}
                aria-describedby={errors.amount ? errorId('amount') : undefined}
                className={cn(inputClass, 'pr-14 tabular-nums')}
              />
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[13px] text-muted-foreground">rúna</span>
            </div>
            <FieldError id={errorId('amount')} message={errors.amount} />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={`${id}-reason`} className={fieldLabelClass}>
                Indok
              </label>
              <span id={counterId} className={cn(hintClass, 'tabular-nums', reasonCount > MAX_REASON && 'text-danger')}>
                {`${reasonCount}/${MAX_REASON}`}
              </span>
            </div>
            <input
              id={`${id}-reason`}
              type="text"
              autoComplete="off"
              value={reasonText}
              onChange={(event) => setReasonText(event.target.value)}
              aria-invalid={errors.reason !== undefined}
              aria-describedby={errors.reason ? `${counterId} ${errorId('reason')}` : counterId}
              className={inputClass}
            />
            <FieldError id={errorId('reason')} message={errors.reason} />
          </div>

          <FieldError id={errorId('form')} message={errors.form} />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border px-5 py-4">
          <Button type="button" variant="outline" onClick={onDone} className={secondaryButtonClass}>
            Mégse
          </Button>
          <Button type="submit" className={goldButtonClass}>
            Tovább
          </Button>
        </div>
      </form>

      <AlertDialog open={confirming} onOpenChange={(next) => !next && !change.isPending && setConfirming(false)}>
        <AlertDialogContent className="gap-4 p-6 text-left sm:max-w-115">
          <AlertDialogTitle className="font-heading text-xl font-bold">Biztosan módosítod a rúnákat?</AlertDialogTitle>
          {asked && (
            // Both lines are the description (a div, so it can hold two paragraphs): a screen reader reads the reason too.
            <AlertDialogDescription render={<div />} className="flex flex-col gap-1.5">
              <p className="font-semibold wrap-anywhere text-foreground">
                {`${player.name}: ${debit ? '-' : '+'}${countFormat.format(asked.amount)} rúna`}
              </p>
              <p className="text-wrap wrap-anywhere text-soft">{`Indok: ${asked.reason}`}</p>
            </AlertDialogDescription>
          )}
          <div className="flex justify-end gap-2.5">
            <AlertDialogCancel variant="outline" disabled={change.isPending} className={confirmButtonClass}>
              Mégse
            </AlertDialogCancel>
            <Button type="button" onClick={send} disabled={change.isPending} className={debit ? confirmDangerButtonClass : confirmButtonClass}>
              {change.isPending ? `${verb}…` : verb}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/** A refusal under its field (or the popup's own line); nothing when there is none. */
function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-sm text-danger">
      {message}
    </p>
  )
}
