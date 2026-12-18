import { faPaperPlane, faQuestion } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type FormEvent, useId, useRef, useState } from 'react'

import { BalanceBar } from '@/components/app/BalanceBar'
import { Panel } from '@/components/app/Panel'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Popup, PopupChoice, PopupFrame } from '@/components/app/Popup'
import { AlertDialog } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { site } from '@/config/site'
import { useMyBalance } from '@/features/home/api'
import type { ApiError } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { isRefusal } from '@/lib/refusal'
import { parseRuneAmount } from '@/lib/runeAmount'

import { type RuneTransfer, useSendRunes } from './api'
import { RecipientField } from './RecipientField'

/** The backend's limit (SendRunesRequest::MAX_AMOUNT); the real one is the balance. */
const MAX_AMOUNT = 1_000_000_000

/** The backend's own text for runes.not_enough, said here first when the balance is known. */
const NOT_ENOUGH = 'Nincs ennyi rúnád.'

const RECIPIENT_LABEL = 'Kinek küldesz?'

/** No answer, or a server error: the runes may have gone. Pressing Igen again is safe (the transfer's id). */
const UNKNOWN_OUTCOME = 'Nem biztos, hogy az átutalás sikerült. Nyomd meg újra az Igent: kétszer biztosan nem küldjük el.'

/** What the popup asks about: the checked values, and the balance when it opened. */
type Asked = RuneTransfer & { balance: number | null | undefined }

type Errors = { recipient?: string; amount?: string; form?: string }

/** Where a refusal shows: under the field it is about, or over the button. */
function errorsOf({ code, message, fieldErrors }: ApiError): Errors {
  if (code === 'runes.not_enough') return { amount: message }
  if (code === 'players.not_found') return { recipient: message }
  const { recipient, amount, transfer_id } = fieldErrors
  if (recipient || amount) return { recipient, amount }
  return { form: transfer_id || message }
}

/**
 * Átutalás (owner, 2026-12-18): one form in the middle, who gets the runes (picked from the players, never just typed)
 * and how many, then a popup that asks before they go.
 *
 * Igen sends them (useSendRunes) and the popup cannot be closed meanwhile. A refusal closes it and shows on the form. An
 * unknown outcome (no answer, a 5xx) stays in it: Igen again sends the SAME transfer, which the server never makes twice;
 * so does asking for the same player and amount again after Mégse.
 */
export function TransferPage() {
  const balance = useMyBalance()
  const transfer = useSendRunes()
  const id = useId()
  const amountInput = useRef<HTMLInputElement>(null)
  const [recipient, setRecipient] = useState<string | null>(null)
  const [amountText, setAmountText] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [asked, setAsked] = useState<Asked | null>(null)
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<'idle' | 'sending' | 'unknown'>('idle')
  // State updates only after a render: a double click must not send two requests.
  const sending = useRef(false)

  const ask = (event: FormEvent) => {
    event.preventDefault()
    const amount = parseRuneAmount(amountText, MAX_AMOUNT)
    // Before the balance check: if it did go through, the new balance may be too small for it.
    if (state === 'unknown' && asked?.recipient === recipient && asked.amount === amount) {
      setErrors({})
      setOpen(true)
      return
    }

    const found: Errors = {}
    if (recipient === null) found.recipient = 'Válassz egy játékost a listából.'
    if (amount === null) found.amount = `Az összeg 1 és ${countFormat.format(MAX_AMOUNT)} közötti egész szám legyen.`
    else if (typeof balance === 'number' && amount > balance) found.amount = NOT_ENOUGH
    setErrors(found)
    if (recipient === null || amount === null || found.amount) return

    setAsked({ id: crypto.randomUUID(), recipient, amount, balance })
    setState('idle')
    setOpen(true)
  }

  const send = () => {
    if (!asked || sending.current) return
    sending.current = true
    const afterUnknown = state === 'unknown'
    setState('sending')
    transfer.mutate(asked, {
      onSuccess: () => {
        setState('idle')
        setOpen(false)
        setRecipient(null)
        setAmountText('')
      },
      onError: (error) => {
        if (!isRefusal(error, afterUnknown, 'runes.transfer_busy')) {
          setState('unknown')
          return
        }
        setState('idle')
        setOpen(false)
        setErrors(errorsOf(error))
      },
      onSettled: () => {
        sending.current = false
      },
    })
  }

  const recipientError = `${id}-recipient-error`
  const amountError = `${id}-amount-error`

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 lg:mt-6">
      <title>{`Átutalás | ${site.name}`}</title>
      <h1 className="content-in text-center font-heading text-4xl font-bold text-foreground md:text-5xl" style={enterAfter(100)}>
        Átutalás
      </h1>
      <BalanceBar balance={balance} />

      <Panel as="section" aria-label="Rúna küldése" className="content-in" style={enterAfter(200)}>
        <form onSubmit={ask} noValidate className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-recipient`} className="text-sm font-semibold text-soft">
              {RECIPIENT_LABEL}
            </label>
            <RecipientField
              id={`${id}-recipient`}
              label={RECIPIENT_LABEL}
              recipient={recipient}
              onChange={(name) => {
                setRecipient(name)
                setErrors((current) => ({ ...current, recipient: undefined }))
                if (name !== null) amountInput.current?.focus()
              }}
              invalid={errors.recipient !== undefined}
              describedBy={errors.recipient && recipientError}
            />
            <FieldError id={recipientError}>{errors.recipient}</FieldError>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-amount`} className="text-sm font-semibold text-soft">
              Mennyit?
            </label>
            <div className="relative">
              <input
                ref={amountInput}
                id={`${id}-amount`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="0"
                value={amountText}
                onChange={(event) => {
                  setAmountText(event.target.value)
                  setErrors((current) => ({ ...current, amount: undefined }))
                }}
                aria-invalid={errors.amount !== undefined}
                aria-describedby={errors.amount && amountError}
                className="h-14 w-full rounded-xl border border-line bg-sunken pr-16 pl-4 text-lg font-bold text-foreground tabular-nums transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-primary/60 focus-visible:ring-3 focus-visible:ring-primary/20 aria-invalid:border-danger"
              />
              <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted-foreground">
                rúna
              </span>
            </div>
            <FieldError id={amountError}>{errors.amount}</FieldError>
          </div>

          <div className="flex flex-col gap-3">
            <FieldError>{errors.form}</FieldError>
            <Button type="submit" className="h-12 w-full rounded-full text-[15px] font-extrabold">
              <FontAwesomeIcon icon={faPaperPlane} aria-hidden="true" className="size-4" />
              Küldés
            </Button>
          </div>
        </form>
      </Panel>

      <AlertDialog open={open} onOpenChange={(next) => !next && state !== 'sending' && setOpen(false)}>
        <PopupFrame>
          {asked && (
            <Popup
              icon={faQuestion}
              tone="primary"
              title="Biztosan elküldöd?"
              body={
                <>
                  <span className="text-2xl font-extrabold text-foreground">{countFormat.format(asked.amount)} rúna</span>
                  <span className="my-1 flex max-w-full items-center gap-2">
                    <span className="sr-only">Címzett:</span>
                    <PlayerHead name={asked.recipient} className="size-7 shrink-0 rounded-md" />
                    <span className="min-w-0 text-base font-bold wrap-anywhere text-foreground">{asked.recipient}</span>
                  </span>
                  {typeof asked.balance === 'number' && (
                    <span>Utána {countFormat.format(asked.balance - asked.amount)} rúnád marad.</span>
                  )}
                  <span className="mt-1 text-xs font-semibold text-soft">Az átutalás nem visszavonható.</span>
                </>
              }
            >
              <PopupChoice
                busy={state === 'sending'}
                busyLabel="Küldés…"
                message={state === 'unknown' ? UNKNOWN_OUTCOME : undefined}
                onConfirm={send}
              />
            </Popup>
          )}
        </PopupFrame>
      </AlertDialog>
    </div>
  )
}
