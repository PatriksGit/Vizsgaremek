import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { fieldLabelClass, hintClass } from '@/components/app/fieldText'
import { Notice } from '@/components/app/Notice'
import { NumberInput } from '@/components/app/NumberInput'
import { AlertDialogDescription } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Segmented } from '@/features/management/shared/controls'
import { ConfirmDialog, PopupDialog } from '@/features/management/shared/dialogs'
import { goldButtonClass, inputClass, secondaryButtonClass } from '@/features/management/shared/look'
import { useHere } from '@/hooks/useHere'
import { countFormat, signedCount } from '@/lib/budapest'
import { parseRuneAmount } from '@/lib/runeAmount'
import { characters } from '@/lib/text'
import { toastMessage } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { useChangePlayerRunes, type ManagementPlayer, type RuneChange } from './playersApi'
import { balanceAfter, checkRuneChange, MAX_AMOUNT, MAX_REASON, refusal, UNKNOWN_OUTCOME, type RuneChangeErrors } from './runeChange'

/** The two relative changes; there is no "set to" on purpose (the RunePoints contract: never an absolute value). */
const CHANGES: { value: RuneChange['change']; label: string }[] = [
  { value: 'credit', label: 'Jóváírás' },
  { value: 'debit', label: 'Levonás' },
]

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
  const [errors, setErrors] = useState<RuneChangeErrors>({})
  // What the confirm shows and sends: the change checked at "Tovább" (kept while the confirm closes) and the balance it
  // was asked with: the page's own may already hold the change while the confirm is open.
  const [asked, setAsked] = useState<{ sent: RuneChange; balance: number | null } | null>(null)
  const [confirming, setConfirming] = useState(false)
  // The newest answer when a change's outcome became unknown: until a newer one comes, its balance may be out of date.
  // The answer itself is compared, not its answeredAt: that counts whole seconds, and two answers may share one.
  const [lostAfter, setLostAfter] = useState<ManagementPlayer | null>(null)
  const outdated = lostAfter === player
  const balance = outdated ? null : player.runes
  // The newest answer, read when a send fails: a return to the tab may have asked the player again while it was on its way.
  const newest = useRef(player)
  useEffect(() => {
    newest.current = player
  }, [player])
  const here = useHere()
  const reasonCount = characters(reasonText.trim())
  const debit = asked?.sent.change === 'debit'
  const verb = debit ? 'Levonás' : 'Jóváírás'

  /** An edit of a field: what was said about it is out of date (the amount's line also depends on the direction). */
  function edited(field: 'amount' | 'reason') {
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function ask(event: FormEvent) {
    event.preventDefault()
    const { errors: found, checked } = checkRuneChange({ change: direction, amount: amountText, reason: reasonText }, balance)
    setErrors(found)
    if (!checked) return
    setAsked({ sent: checked, balance })
    setConfirming(true)
  }

  // Awaited, not mutate()'s callbacks: those never run once the manager has gone Back, and a failure would stay unsaid.
  async function send() {
    if (!asked) return
    try {
      await change.mutateAsync(asked.sent)
      setConfirming(false)
      toast.success('Rúnák módosítva.')
      onDone()
    } catch (failure) {
      setConfirming(false)
      const found = refusal(failure)
      const lost = found.form === UNKNOWN_OUTCOME
      if (lost) setLostAfter(newest.current)
      // Only "maybe it went through" stays in the popup, in sight until the manager has looked; a plain refusal (429, a
      // manager's account) is a toast like everywhere, and moves nothing.
      setErrors(lost ? found : { ...found, form: undefined })
      // The popup is gone with its page: a toast says it instead, and about whom.
      if (here.current === null) toastMessage(`${player.name}: ${Object.values(found).find(Boolean)}`)
      else if (found.form && !lost) toastMessage(found.form)
    }
  }

  const errorId = (field: keyof RuneChangeErrors) => `${id}-${field}-error`
  const counterId = `${id}-counter`
  const balanceId = `${id}-balance`
  // What the typed amount would leave, as soon as it is one the popup accepts.
  const typed = parseRuneAmount(amountText, MAX_AMOUNT)
  const left = typed === null || balance === null || errors.amount ? null : balanceAfter(balance, { change: direction, amount: typed })

  return (
    <>
      <form onSubmit={ask} noValidate>
        {/* 28 px at the bottom: the reason's error needs them (FieldError), it lay 4 px above the buttons' line. */}
        <div className="flex flex-col gap-7 p-6 pb-7">
          {errors.form && (
            <Notice tone="danger" id={errorId('form')} role="alert">
              {errors.form}
            </Notice>
          )}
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
              <NumberInput
                id={`${id}-amount`}
                spaces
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

        </div>

        <div className="flex flex-wrap justify-end gap-2.5 border-t border-border px-6 py-4">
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
              {`${player.name}: ${signedCount(debit ? -asked.sent.amount : asked.sent.amount)} rúna`}
            </p>
            <p className="text-wrap wrap-anywhere text-soft">{`Indok: ${asked.sent.reason}`}</p>
            {asked.balance !== null && (
              <p className="text-soft tabular-nums">
                {`Egyenleg: ${countFormat.format(asked.balance)} → ${countFormat.format(balanceAfter(asked.balance, asked.sent))} rúna`}
              </p>
            )}
          </AlertDialogDescription>
        )}
      </ConfirmDialog>
    </>
  )
}
