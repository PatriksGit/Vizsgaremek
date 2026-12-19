import { faPaperPlane, faQuestion } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type FormEvent, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { BackLink } from '@/components/app/BackLink'
import { BalanceBar } from '@/components/app/BalanceBar'
import { focusRing, textBoxLook } from '@/components/app/interactive'
import { Notice } from '@/components/app/Notice'
import { PageTitle } from '@/components/app/PageTitle'
import { Panel } from '@/components/app/Panel'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Popup, PopupChoice, PopupFrame } from '@/components/app/Popup'
import { AlertDialog } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { PAGES } from '@/features/app/nav'
import { useMyBalance } from '@/features/home/api'
import { useHere } from '@/hooks/useHere'
import type { ApiError } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { isRefusal } from '@/lib/refusal'
import { parseRuneAmount } from '@/lib/runeAmount'
import { toastMessage } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { type RuneTransfer, useSendRunes } from './api'
import { RecipientField } from './RecipientField'
import { useUnanswered } from './unanswered'

/** The backend's limit (SendRunesRequest::MAX_AMOUNT); the real one is the balance. */
const MAX_AMOUNT = 1_000_000_000

/** What is wrong with the typed amount, or null. A balance that cannot be read stops nobody: the backend checks it. */
function amountProblem(text: string, balance: number | null | undefined): string | null {
  if (text.trim() === '') return 'Írd be, hány rúnát küldesz.'
  const amount = parseRuneAmount(text, Number.MAX_SAFE_INTEGER)
  if (amount === null) return 'Egész számot írj be, legalább 1-et.'
  if (balance === 0) return 'Nincs rúnád, amit elküldhetnél.'
  if (typeof balance === 'number' && amount > balance) return `Legfeljebb ${countFormat.format(balance)} rúnát küldhetsz.`
  if (amount > MAX_AMOUNT) return `Egyszerre legfeljebb ${countFormat.format(MAX_AMOUNT)} rúnát küldhetsz.`
  return null
}

const RECIPIENT_LABEL = 'Kinek küldesz?'

/** No answer, or a server error: the runes may have gone. Pressing Igen again is safe (the transfer's id). */
const UNKNOWN_OUTCOME = 'Nem kaptunk biztos választ. Nyomd meg újra az Igent: kétszer biztosan nem küldjük el.'

/** What the popup asks about: the checked values, the balance when it opened, and whether it was sent already with no answer. */
type Asked = RuneTransfer & { balance: number | null | undefined; unknown: boolean }

/** What a transfer that went says. After an unanswered try it was asked for twice: that only one went must be said. */
const sentText = ({ amount, recipient, unknown }: Asked) =>
  `Elküldtél ${countFormat.format(amount)} rúnát neki: ${recipient}.${unknown ? ' Összesen egyszer küldtük el.' : ''}`

type Errors = { recipient?: string; amount?: string }

/** What a refusal says about a field; nothing when it is about no field (the toast says it). */
function errorsOf({ code, message, fieldErrors }: ApiError): Errors {
  if (code === 'runes.not_enough') return { amount: message }
  if (code === 'players.not_found') return { recipient: message }
  return { recipient: fieldErrors.recipient, amount: fieldErrors.amount }
}

/**
 * Átutalás (owner, 2026-12-18): one form in the middle, who gets the runes (picked from the players, never just typed)
 * and how many, then a popup that asks before they go.
 *
 * Igen sends them (useSendRunes) and the popup cannot be closed meanwhile. A success and a refusal close it and show on
 * the form. An unknown outcome (no answer, a 5xx) stays in it: Igen again sends the SAME transfer, which the server never
 * makes twice; so does asking for the same player and amount again after Mégse. Until it has an answer the form keeps
 * saying that those runes may have gone.
 */
export function TransferPage() {
  const balance = useMyBalance()
  const { mutateAsync, isPending: busy } = useSendRunes()
  const id = useId()
  const [recipient, setRecipient] = useState<string | null>(null)
  const [amountText, setAmountText] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [asked, setAsked] = useState<Asked | null>(null)
  const [open, setOpen] = useState(false)
  /** Sent, but how they ended is not known. Only a definite answer takes one out. */
  const unanswered = useUnanswered<RuneTransfer>('transfers')
  /** The transfer that has just gone, until the form is used again. */
  const [done, setDone] = useState<Asked | null>(null)
  // State updates only after a render: a double click must not send two requests.
  const sending = useRef(false)
  /** Where the closing popup puts the focus; null: back where it was. */
  const focusNext = useRef<string | null>(null)
  /** null once the player has left: what the page would have said is then a toast. */
  const here = useHere()

  const part = (name: 'recipient' | 'amount' | 'done') => `${id}-${name}`
  const unknown = asked?.unknown === true

  /** An edit of a field: what was said about it is out of date. */
  const edited = (field: 'recipient' | 'amount') => {
    setErrors((current) => ({ ...current, [field]: undefined }))
    setDone(null)
  }

  const openPopup = (next: Asked) => {
    setErrors({})
    setDone(null)
    setAsked(next)
    focusNext.current = null
    setOpen(true)
  }

  const ask = (event: FormEvent) => {
    event.preventDefault()
    const amount = parseRuneAmount(amountText, MAX_AMOUNT)
    // Before the balance check: if it did go through, the new balance may be too small for it.
    const again = unanswered.writes.find((one) => one.recipient === recipient && one.amount === amount)
    if (again) return openPopup({ ...again, balance, unknown: true })

    const problem = amountProblem(amountText, balance)
    if (recipient === null || amount === null || problem) {
      setErrors({ recipient: recipient === null ? 'Válassz egy játékost a listából.' : undefined, amount: problem ?? undefined })
      document.getElementById(part(recipient === null ? 'recipient' : 'amount'))?.focus()
      return
    }
    openPopup({ id: crypto.randomUUID(), recipient, amount, balance, unknown: false })
  }

  // Awaited, not mutate()'s callbacks: those do not run once the player has left the page.
  const send = async () => {
    if (!asked || sending.current) return
    sending.current = true
    const { id, recipient, amount } = asked
    unanswered.add({ id, recipient, amount })
    try {
      await mutateAsync(asked)
      unanswered.remove(id)
      if (here.current === null) toast.success(sentText(asked))
      focusNext.current = part('done')
      setDone(asked)
      setOpen(false)
      setRecipient(null)
      setAmountText('')
    } catch (error) {
      if (!isRefusal(error, unknown, 'runes.transfer_busy')) {
        setAsked({ ...asked, unknown: true })
        if (here.current === null) toastMessage('Nem tudjuk, hogy az átutalás sikerült-e. Nézd meg a Naplót.')
        return
      }
      unanswered.remove(id)
      const found = errorsOf(error)
      focusNext.current = found.recipient ? part('recipient') : found.amount ? part('amount') : null
      setErrors(found)
      if (here.current === null || (!found.recipient && !found.amount)) toastMessage(error.fieldErrors.transfer_id || error.message)
      setOpen(false)
    } finally {
      sending.current = false
    }
  }

  const recipientError = `${part('recipient')}-error`
  const amountError = `${part('amount')}-error`

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 lg:mt-6">
      <BackLink to={PAGES.runes} className="md:hidden">
        Vissza: Rúnák
      </BackLink>
      <PageTitle>Átutalás</PageTitle>
      <BalanceBar balance={balance} />

      <Panel as="section" aria-label="Rúna küldése" className="content-in" style={enterAfter(200)}>
        <form onSubmit={ask} noValidate className="flex flex-col gap-7">
          {done && (
            <Notice tone="ok" className="fade-in">
              {/* It takes the focus when the popup closes, which also reads it out: no live region, no toast over the title. */}
              <p id={part('done')} tabIndex={-1} className="font-semibold wrap-anywhere outline-none">
                {sentText(done)}
              </p>
              <LogLink>Megnézem a Naplóban</LogLink>
            </Notice>
          )}

          <div className="flex flex-col gap-2">
            <label htmlFor={part('recipient')} className="text-sm font-semibold text-soft">
              {RECIPIENT_LABEL}
            </label>
            <RecipientField
              id={part('recipient')}
              label={RECIPIENT_LABEL}
              recipient={recipient}
              onChange={(name) => {
                setRecipient(name)
                edited('recipient')
                if (name !== null) document.getElementById(part('amount'))?.focus()
              }}
              invalid={errors.recipient !== undefined}
              describedBy={errors.recipient && recipientError}
            />
            <FieldError id={recipientError}>{errors.recipient}</FieldError>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={part('amount')} className="text-sm font-semibold text-soft">
              Mennyit?
            </label>
            <div className="relative">
              <input
                id={part('amount')}
                type="text"
                inputMode="numeric"
                // As many digits as parseRuneAmount reads: anything cut here is far above every balance.
                maxLength={15}
                autoComplete="off"
                placeholder="0"
                value={amountText}
                onChange={(event) => {
                  setAmountText(event.target.value)
                  edited('amount')
                }}
                aria-invalid={errors.amount !== undefined}
                aria-describedby={errors.amount && amountError}
                className={cn(textBoxLook, 'h-14 pr-16 pl-4 text-lg font-bold tabular-nums')}
              />
              <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted-foreground">
                rúna
              </span>
            </div>
            <FieldError id={amountError}>{errors.amount}</FieldError>
          </div>

          <div className="flex flex-col gap-3">
            {!open && unanswered.writes.length > 0 && (
              <Notice tone="warn" role="alert">
                {unanswered.writes.map((one) => (
                  <p key={one.id} className="font-semibold wrap-anywhere">
                    Lehet, hogy elment: {countFormat.format(one.amount)} rúna neki: {one.recipient}.
                  </p>
                ))}
                <p>Nézd meg a Naplót, mielőtt újat küldesz.</p>
                <LogLink>Megnyitom a Naplót</LogLink>
              </Notice>
            )}
            <Button type="submit" size="pill-lg">
              <FontAwesomeIcon icon={faPaperPlane} aria-hidden="true" className="size-4" />
              Küldés
            </Button>
          </div>
        </form>
      </Panel>

      <AlertDialog open={open} onOpenChange={(next) => !next && !busy && setOpen(false)}>
        <PopupFrame finalFocus={() => (focusNext.current && document.getElementById(focusNext.current)) || true}>
          {asked && (
            <Popup
              icon={faQuestion}
              tone="primary"
              title={unknown ? 'Nem tudjuk, sikerült-e' : 'Biztosan elküldöd?'}
              body={
                <>
                  <span className="mt-2 text-3xl font-extrabold text-foreground">{countFormat.format(asked.amount)} rúna</span>
                  <span className="my-1 flex max-w-full items-center gap-2">
                    <span className="sr-only">Címzett:</span>
                    <PlayerHead name={asked.recipient} className="size-7 shrink-0 rounded-md" />
                    <span className="min-w-0 text-base font-bold wrap-anywhere text-foreground">{asked.recipient}</span>
                  </span>
                  {!unknown && typeof asked.balance === 'number' && (
                    <span>Utána {countFormat.format(asked.balance - asked.amount)} rúnád marad.</span>
                  )}
                  <span className="mt-1 font-semibold text-foreground">Az átutalás nem visszavonható.</span>
                </>
              }
            >
              <PopupChoice
                busy={busy}
                busyLabel="Küldés…"
                message={unknown && !busy ? UNKNOWN_OUTCOME : undefined}
                onConfirm={() => void send()}
              />
            </Popup>
          )}
        </PopupFrame>
      </AlertDialog>
    </div>
  )
}

function LogLink({ children }: { children: string }) {
  return (
    <Link
      to={PAGES.runeLog}
      className={cn('inline-flex items-center self-start rounded-md text-sm font-semibold text-primary underline-offset-4 hover:underline max-md:min-h-11', focusRing)}
    >
      {children}
    </Link>
  )
}
