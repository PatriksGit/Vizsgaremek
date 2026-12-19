import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { Notice } from '@/components/app/Notice'
import { AlertDialogDescription } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { useHere } from '@/hooks/useHere'
import { ApiError } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { parseRuneAmount } from '@/lib/runeAmount'
import { characters } from '@/lib/text'
import { toastMessage } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import {
  fieldLabelClass,
  goldButtonClass,
  hintClass,
  inputClass,
  secondaryButtonClass,
} from './look'
import { ConfirmDialog, PopupDialog } from './dialogs'
import { useChangePlayerRunes, type ManagementPlayer, type RuneChange } from './playersApi'
import { Segmented } from './ui'

/** The backend's limits for a rune change, repeated for the browser (the backend checks them again). */
const MAX_AMOUNT = 1_000_000
const MAX_REASON = 200

/** The backend's own text for management.not_enough_runes, said by the browser first for a debit over the balance. */
const NOT_ENOUGH_RUNES = 'Nincs ennyi rúnája.'
const AMOUNT_ERROR = '1 és 1 000 000 közötti egész szám kell.'

/** The two relative changes; there is no "set to" on purpose (the RunePoints contract: never an absolute value). */
const CHANGES: { value: RuneChange['change']; label: string }[] = [
  { value: 'credit', label: 'Jóváírás' },
  { value: 'debit', label: 'Levonás' },
]

/** A line under a field (its name as the backend's 422 names it), or the popup's own line (`form`). */
type Errors = Partial<Record<'amount' | 'reason' | 'form', string>>

/** The balance after the asked change. */
function after(balance: number, { change, amount }: Omit<RuneChange, 'reason'>) {
  return change === 'debit' ? balance - amount : balance + amount
}

/** A failure without the backend's answer: the change may well have landed (each send is a new change in RunePoints). */
const UNKNOWN_OUTCOME = 'Nem biztos, hogy a módosítás megtörtént. Nézd meg az egyenleget és a Naplót, mielőtt újra próbálod.'

/**
 * Where a refusal shows: "Nincs ennyi rúnája." (management.not_enough_runes) and a 422 field error under their field,
 * anything else the backend refused (a manager's account, 429) in the popup's own line. A failure without a code (a
 * timeout, a dropped connection, a proxy's 502-504, an answer that could not be read) means the answer was lost, and a
 * 5xx may come after the RunePoints commit (the fresh details' same-IP read failed, or MySQL dropped mid-commit): in
 * both the change may well stand, so the popup's line says to look first.
 */
function refusal(failure: unknown): Errors {
  if (!(failure instanceof ApiError) || failure.code === null || failure.status >= 500) return { form: UNKNOWN_OUTCOME }
  if (failure.code === 'management.not_enough_runes') return { amount: failure.message }
  const { amount, reason } = failure.fieldErrors
  if (amount || reason) return { amount, reason }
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
    // 460 px: the switch's two 190 px parts side by side.
    <PopupDialog title="Rúna módosítása" description={player.name} open={open} onOpenChange={onOpenChange} className="sm:max-w-115">
      <RuneChangeForm player={player} onDone={() => onOpenChange(false)} />
    </PopupDialog>
  )
}

/**
 * The popup's body and footer. "Tovább" checks the fields here first (no request for a refused one), then asks. The
 * confirm sends once (ConfirmDialog); a success closes both and the tile shows the answer's balance, a refusal closes
 * only the confirm and shows under its field in the still-open popup. After any failure the tile and Előzmények are asked again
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
  // The balance it was asked with: the page's own may already hold the change while the confirm is open.
  const [askedBalance, setAskedBalance] = useState<number | null>(null)
  const [confirming, setConfirming] = useState(false)
  // The answer a change of unknown outcome was sent over: until a newer one comes, its balance may be out of date.
  const [lostAt, setLostAt] = useState<number | null>(null)
  const outdated = lostAt === player.answeredAt
  const balance = outdated ? null : player.runes
  const here = useHere()
  const reasonCount = characters(reasonText.trim())
  const debit = asked?.change === 'debit'
  const verb = debit ? 'Levonás' : 'Jóváírás'

  /** An edit of a field: what was said about it is out of date (the amount's line also depends on the direction). */
  function edited(field: 'amount' | 'reason') {
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function ask(event: FormEvent) {
    event.preventDefault()
    const amount = parseRuneAmount(amountText, MAX_AMOUNT)
    const reason = reasonText.trim()
    const found: Errors = {}
    if (amount === null) found.amount = AMOUNT_ERROR
    if (!reason) found.reason = 'Írd be az indokot.'
    else if (characters(reason) > MAX_REASON) found.reason = 'Az indok legfeljebb 200 karakter lehet.'
    // A debit larger than the balance shown is refused here (the backend checks it again); equal is allowed (it ends at 0).
    if (amount !== null && direction === 'debit' && balance !== null && amount > balance) found.amount = NOT_ENOUGH_RUNES
    setErrors(found)
    if (amount === null || found.amount || found.reason) return
    setAsked({ change: direction, amount, reason })
    setAskedBalance(balance)
    setConfirming(true)
  }

  // Awaited, not mutate()'s callbacks: those never run once the manager has gone Back, and a failure would stay unsaid.
  async function send() {
    if (!asked) return
    try {
      await change.mutateAsync(asked)
      setConfirming(false)
      toast.success('Rúnák módosítva.')
      onDone()
    } catch (failure) {
      setConfirming(false)
      const found = refusal(failure)
      if (found.form === UNKNOWN_OUTCOME) setLostAt(player.answeredAt)
      setErrors(found)
      // The popup is gone with its page: a toast says it instead, and about whom.
      if (here.current === null) toastMessage(`${player.name}: ${Object.values(found).find(Boolean)}`)
    }
  }

  const errorId = (field: keyof Errors) => `${id}-${field}-error`
  const counterId = `${id}-counter`
  const balanceId = `${id}-balance`
  // What the typed amount would leave, as soon as it is one the popup accepts.
  const typed = parseRuneAmount(amountText, MAX_AMOUNT)
  const left = typed === null || balance === null || errors.amount ? null : after(balance, { change: direction, amount: typed })

  return (
    <>
      <form onSubmit={ask} noValidate>
        <div className="flex flex-col gap-7 p-6">
          <Segmented
            legend="Módosítás iránya"
            name={`${id}-change`}
            options={CHANGES}
            value={direction}
            onChange={(next) => {
              setDirection(next)
              edited('amount')
            }}
          />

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
                onChange={(event) => {
                  setAmountText(event.target.value)
                  edited('amount')
                }}
                aria-invalid={errors.amount !== undefined}
                aria-describedby={cn(player.runes !== null && balanceId, errors.amount && errorId('amount')) || undefined}
                className={cn(inputClass, 'pr-14 tabular-nums')}
              />
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[13px] text-muted-foreground">rúna</span>
            </div>
            {player.runes !== null && (
              <p id={balanceId} className={cn(hintClass, 'tabular-nums')}>
                {outdated ? (
                  `A módosítás előtt ${countFormat.format(player.runes)} rúnája volt, azóta nem jött friss adat: töltsd újra az oldalt.`
                ) : (
                  <>
                    Most {countFormat.format(player.runes)} rúnája van
                    {left !== null && left >= 0 && `, utána ${countFormat.format(left)} lesz`}.
                  </>
                )}
              </p>
            )}
            <FieldError id={errorId('amount')}>{errors.amount}</FieldError>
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
              onChange={(event) => {
                setReasonText(event.target.value)
                edited('reason')
              }}
              aria-invalid={errors.reason !== undefined}
              aria-describedby={errors.reason ? `${counterId} ${errorId('reason')}` : counterId}
              className={inputClass}
            />
            <FieldError id={errorId('reason')}>{errors.reason}</FieldError>
          </div>

          {errors.form && (
            // Kept in the popup, not a toast: "maybe it went through" must stay in sight until the manager has looked.
            <Notice tone="danger" id={errorId('form')} role="alert">
              {errors.form}
            </Notice>
          )}
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border px-6 py-4">
          <Button type="button" variant="outline" onClick={onDone} className={secondaryButtonClass}>
            Mégse
          </Button>
          <Button type="submit" className={goldButtonClass}>
            Tovább
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Biztosan módosítod a rúnákat?"
        action={verb}
        danger={debit}
        pending={change.isPending}
        onConfirm={send}
      >
        {asked && (
          // All lines are the description (a div, so it can hold paragraphs): a screen reader reads the reason and balance too.
          <AlertDialogDescription render={<div />} className="flex flex-col gap-1.5">
            <p className="font-semibold wrap-anywhere text-foreground">
              {`${player.name}: ${debit ? '-' : '+'}${countFormat.format(asked.amount)} rúna`}
            </p>
            <p className="text-wrap wrap-anywhere text-soft">{`Indok: ${asked.reason}`}</p>
            {askedBalance !== null && (
              <p className="text-soft tabular-nums">
                {`Egyenleg: ${countFormat.format(askedBalance)} → ${countFormat.format(after(askedBalance, asked))} rúna`}
              </p>
            )}
          </AlertDialogDescription>
        )}
      </ConfirmDialog>
    </>
  )
}
