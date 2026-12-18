import { faCheck, faQuestion, faXmark, type IconDefinition } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type ReactNode, useRef, useState } from 'react'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { ApiError, formMessage } from '@/lib/api'
import { budapestDay, countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import { type MyRank, type Rank, useBuyRank } from './api'
import { addDays, isExtending, type Ownership, ownershipOf, seasonOver } from './dates'

type PurchaseDialogProps = {
  /** The rank being bought; null keeps the dialog shut. */
  rank: Rank | null
  /** The duration whose button was pressed. */
  days: number
  /** This opening's purchase id: every press of Igen sends the same one, so it is charged once (useBuyRank). */
  purchaseId: string
  /** The player's ranks; undefined when they are not read. */
  mine: MyRank[] | undefined
  /** The player's runes: undefined while loading, null when they cannot be read. */
  balance: number | null | undefined
  now: Date
  onClose: () => void
  /**
   * Open or closing. The rank stays while it closes, so the exit animation shows its content, not an
   * empty frame (review 2026-11-17, UI-N2).
   */
  open: boolean
  /** The exit animation has finished: the rank can go. */
  onClosed: () => void
  /** Where focus goes when it closes (true: back to what opened it). */
  finalFocus?: () => HTMLElement | true
}

const buttonLook = 'flex min-h-12 items-center justify-center rounded-full px-4 text-[15px] font-extrabold transition-colors'

/** No answer, or a server error: the runes may have been taken. Pressing Igen again is safe (the purchase id). */
const UNKNOWN_OUTCOME = 'Nem biztos, hogy a vásárlás sikerült. Nyomd meg újra az Igent: kétszer biztosan nem vonjuk le az árát.'

/** What happened to this opening's purchase since Igen was pressed. */
type Attempt = {
  purchaseId: string
  /** `unknown`: it was sent, and nobody told how it ended. `refused`: the server said no, nothing was taken. */
  state: 'sending' | 'unknown' | 'refused' | 'done'
  message?: string
  /** What the popup knew when Igen was pressed. */
  balance: number | null | undefined
  ownership: Ownership
}

/**
 * Whether the server's answer means that this purchase was not made. A 5xx or no answer never does. After an unknown
 * try only an answer that looked for the purchase does (a 409, a 422): a 429 or a rank gone from the shop (404) says
 * nothing about the earlier one, and a busy balance (ranks.purchase_busy) may be that very try, still being written.
 */
function isRefusal(error: unknown, afterUnknown: boolean) {
  if (!(error instanceof ApiError) || error.status < 400 || error.status >= 500) return false
  if (!afterUnknown || error.status === 422) return true
  return error.status === 409 && error.code !== 'ranks.purchase_busy'
}

/**
 * The popup a duration button opens (owner, 2026-11-17): it checks the runes
 * first. Too few -> an X in a circle, "Nincs elég rúnád a rang
 * megvásárlásához.", how many are missing, and Bezárás (no top-up link while
 * rune buying is hidden, owner 2026-11-22). Enough
 * (or a balance that cannot be read: it never claims a shortage it cannot
 * see) -> a ? in a circle, "Biztosan szeretnéd megvásárolni a rangot?", the
 * price and the expiry, then Igen / Mégse. A seasonal rank whose time ran out
 * while it was open can no longer be bought.
 *
 * Igen buys it (useBuyRank): while it runs the popup cannot be closed; a
 * success closes it; a refusal shows the server's reason; an unknown outcome
 * says so and lets the player press Igen again. While it runs and after an
 * unknown outcome the popup keeps the balance and the rank it asked with --
 * why: the purchase may be made, and the new balance would then say "Nincs
 * elég rúnád" about a rank just bought.
 *
 * A shadcn AlertDialog: no X in the corner and a tap beside it does not close
 * it; only its buttons or Esc do.
 */
export function PurchaseDialog({
  rank,
  days,
  purchaseId,
  mine,
  balance: balanceNow,
  now,
  onClose,
  open,
  onClosed,
  finalFocus,
}: PurchaseDialogProps) {
  const buy = useBuyRank()
  // isPending updates only after a render: a double click must not send two requests.
  const sending = useRef(false)
  const [last, setAttempt] = useState<Attempt | null>(null)
  const attempt = last?.purchaseId === purchaseId ? last : null
  const asked = attempt !== null && attempt.state !== 'refused' ? attempt : null
  const busy = attempt?.state === 'sending'

  const price = rank?.prices.find((option) => option.days === days)?.runes ?? 0
  const balance = asked ? asked.balance : balanceNow
  const ownership = asked?.ownership ?? (rank && ownershipOf(rank, mine, now))
  const extending = ownership !== null && isExtending(ownership)
  const missing = typeof balance === 'number' ? price - balance : 0

  const confirm = () => {
    if (!rank || !ownership || sending.current) return
    sending.current = true
    const afterUnknown = attempt?.state === 'unknown'
    const sent = { purchaseId, balance, ownership }
    setAttempt({ ...sent, state: 'sending' })
    buy.mutate(
      { rank, days, price, purchaseId },
      {
        onSuccess: () => {
          setAttempt({ ...sent, state: 'done' })
          onClose()
        },
        onError: (error) =>
          setAttempt(
            isRefusal(error, afterUnknown)
              ? { ...sent, state: 'refused', message: (error instanceof ApiError && error.fieldErrors.purchase_id) || formMessage(error) }
              : { ...sent, state: 'unknown', message: UNKNOWN_OUTCOME },
          ),
        onSettled: () => {
          sending.current = false
        },
      },
    )
  }

  return (
    <AlertDialog
      open={open || busy}
      onOpenChange={(next) => !next && !busy && onClose()}
      onOpenChangeComplete={(next) => !next && onClosed()}
    >
      <AlertDialogContent
        finalFocus={finalFocus}
        className="justify-items-center gap-5 px-6 pt-8 pb-6 text-center sm:max-w-100"
      >
        {rank &&
          ownership &&
          (!asked && ownership.permanent ? (
            <Popup icon={faCheck} tone="primary" title="Ez a rang már örökre a tiéd." body={rank.name}>
              <CloseButton />
            </Popup>
          ) : !asked && seasonOver(rank, now) ? (
            <Popup icon={faXmark} tone="danger" title="Ez a rang már nem vásárolható." body={`${rank.name} · a szezon véget ért.`}>
              <CloseButton />
            </Popup>
          ) : missing > 0 ? (
            <Popup
              icon={faXmark}
              tone="danger"
              title={`Nincs elég rúnád a rang ${extending ? 'meghosszabbításához' : 'megvásárlásához'}.`}
              body={
                <>
                  <span>{`${rank.name} · ${days} nap · ${countFormat.format(price)} rúna`}</span>
                  <span className="font-semibold text-danger">Még {countFormat.format(missing)} rúna hiányzik.</span>
                </>
              }
            >
              <CloseButton />
            </Popup>
          ) : (
            <Popup
              icon={faQuestion}
              tone="primary"
              title={`Biztosan szeretnéd ${extending ? 'meghosszabbítani' : 'megvásárolni'} a rangot?`}
              body={
                <>
                  <span>{`${rank.name} · ${days} nap`}</span>
                  <span className="text-2xl font-extrabold text-foreground">{countFormat.format(price)} rúna</span>
                  <Expiry ownership={ownership} days={days} now={now} />
                  <span className="mt-1 text-xs font-semibold text-soft">A vásárlás nem visszavonható.</span>
                </>
              }
            >
              <div className="flex w-full flex-col gap-3">
                {attempt?.message && (
                  <p role="alert" className="text-sm font-semibold text-pretty text-danger">
                    {attempt.message}
                  </p>
                )}
                {/* "Igen v Mégse" (owner, 2026-11-17): Igen first, green; Mégse red. */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={confirm}
                    className={cn(buttonLook, 'bg-ok text-background hover:bg-ok/85 disabled:cursor-not-allowed disabled:opacity-50')}
                  >
                    {busy ? 'Vásárlás…' : 'Igen'}
                  </button>
                  <AlertDialogCancel
                    variant="ghost"
                    disabled={busy}
                    className={cn(buttonLook, 'h-auto bg-danger text-background hover:bg-danger/85 hover:text-background')}
                  >
                    Mégse
                  </AlertDialogCancel>
                </div>
              </div>
            </Popup>
          ))}
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** The rank's new expiry; only that the days add up while the one it has now is not known. */
function Expiry({ ownership, days, now }: { ownership: Ownership; days: number; now: Date }) {
  if (ownership.unknown) return <span>Ha már megvan ez a rangod, a napok hozzáadódnak.</span>
  if (ownership.pending) return <span>A napok hozzáadódnak ahhoz, amit már megvettél.</span>
  return (
    <span>
      {ownership.until ? 'Új lejárat' : 'Lejárat'}:{' '}
      <strong className="text-foreground">{budapestDay(addDays(ownership.until ?? now, days))}</strong>
    </span>
  )
}

/** The only button of a popup that cannot go on (too few runes, the season over). */
function CloseButton() {
  return (
    <AlertDialogCancel variant="ghost" className={cn(buttonLook, 'h-auto w-full bg-raised text-foreground hover:bg-raised/80')}>
      Bezárás
    </AlertDialogCancel>
  )
}

const tones = {
  primary: 'border-primary/45 text-primary',
  danger: 'border-danger/45 text-danger',
}

/** The popup's body: the icon in a circle, the question, its details, then its buttons. */
function Popup({
  icon,
  tone,
  title,
  body,
  children,
}: {
  icon: IconDefinition
  tone: keyof typeof tones
  title: string
  body: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <span aria-hidden="true" className={cn('popup-icon flex size-18 items-center justify-center rounded-full border-4', tones[tone])}>
        <FontAwesomeIcon icon={icon} className="size-8" />
      </span>
      <div className="flex flex-col items-center gap-2">
        <AlertDialogTitle className="font-heading text-[22px] leading-tight font-bold text-balance">{title}</AlertDialogTitle>
        <AlertDialogDescription render={<div />} className="flex flex-col items-center gap-1 text-sm text-pretty text-muted-foreground">
          {body}
        </AlertDialogDescription>
      </div>
      {children}
    </>
  )
}
