import { faCheck, faQuestion, faXmark } from '@fortawesome/free-solid-svg-icons'
import { useRef, useState } from 'react'

import { Popup, PopupChoice, PopupClose, PopupFrame } from '@/components/app/Popup'
import { AlertDialog } from '@/components/ui/alert-dialog'
import { budapestDay, countFormat } from '@/lib/budapest'
import { isRefusal } from '@/lib/refusal'

import { type MyRank, type Rank, useBuyRank } from './api'
import { addDays, isExtending, type Ownership, ownershipOf, seasonOver } from './dates'

type PurchaseDialogProps = {
  /** The rank being bought; null keeps the dialog shut. */
  rank: Rank | null
  /** The duration whose button was pressed. */
  days: number
  /** This purchase's id: every press of Igen sends the same one, so it is charged once (useBuyRank). */
  purchaseId: string
  /** The player's ranks; undefined when they are not read. */
  mine: MyRank[] | undefined
  /** The player's runes: undefined while loading, null when they cannot be read. */
  balance: number | null | undefined
  now: Date
  onClose: () => void
  /** The server answered Igen (true), or nobody told how it ended (false). */
  onAnswer: (known: boolean) => void
  /**
   * Open or closing. The rank stays while it closes, so the exit animation shows its content, not an
   * empty frame (review 2026-11-17, UI-N2).
   */
  open: boolean
  /** Still sold for these days. If not, the popup closes by itself, but never once Igen was pressed: its answer must be read. */
  onSale: boolean
  /** The exit animation has finished: the rank can go. */
  onClosed: () => void
  /** Where focus goes when it closes (true: back to what opened it). */
  finalFocus?: () => HTMLElement | true
}

/** No answer, or a server error: the runes may have been taken. Pressing Igen again is safe (the purchase id). */
const UNKNOWN_OUTCOME = 'Nem biztos, hogy a vásárlás sikerült. Nyomd meg újra az Igent: kétszer biztosan nem vonjuk le az árát.'

/** What happened to a purchase since Igen was pressed. */
type Attempt = {
  purchaseId: string
  /** `unknown`: it was sent, and nobody told how it ended. `refused`: the server said no, nothing was taken. */
  state: 'sending' | 'unknown' | 'refused' | 'done'
  message?: string
  /** An earlier press may have taken the price already, so what is left cannot be told. */
  unsure: boolean
  /** What the popup knew when Igen was pressed. Sent again, it is the purchase the player said yes to: the same price. */
  price: number
  balance: number | null | undefined
  ownership: Ownership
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
 * unknown outcome the popup keeps the price, the balance and the rank it asked with --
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
  onAnswer,
  open,
  onSale,
  onClosed,
  finalFocus,
}: PurchaseDialogProps) {
  const buy = useBuyRank()
  // isPending updates only after a render: a double click must not send two requests.
  const sending = useRef(false)
  // By purchase id: one that ended unknown is still unknown when its popup is opened again.
  const [attempts, setAttempts] = useState<Record<string, Attempt | undefined>>({})
  const setAttempt = (next: Attempt) => setAttempts((current) => ({ ...current, [next.purchaseId]: next }))
  const attempt = attempts[purchaseId] ?? null
  const asked = attempt !== null && attempt.state !== 'refused' ? attempt : null
  const busy = attempt?.state === 'sending'

  const price = asked?.price ?? rank?.prices.find((option) => option.days === days)?.runes ?? 0
  const balance = asked ? asked.balance : balanceNow
  const ownership = asked?.ownership ?? (rank && ownershipOf(rank, mine, now))
  const extending = ownership !== null && isExtending(ownership)
  const missing = typeof balance === 'number' ? price - balance : 0

  const confirm = () => {
    if (!rank || !ownership || sending.current) return
    sending.current = true
    const afterUnknown = attempt?.state === 'unknown'
    const sent = { purchaseId, price, balance, ownership, unsure: afterUnknown }
    setAttempt({ ...sent, state: 'sending' })
    buy.mutate(
      { rank, days, price, purchaseId },
      {
        onSuccess: () => {
          setAttempt({ ...sent, state: 'done' })
          onAnswer(true)
          onClose()
        },
        onError: (error) => {
          const refused = isRefusal(error, afterUnknown, 'ranks.purchase_busy')
          setAttempt(
            refused
              ? { ...sent, unsure: false, state: 'refused', message: error.fieldErrors.purchase_id || error.message }
              : { ...sent, unsure: true, state: 'unknown', message: UNKNOWN_OUTCOME },
          )
          onAnswer(refused)
        },
        onSettled: () => {
          sending.current = false
        },
      },
    )
  }

  return (
    <AlertDialog
      open={open && (onSale || attempt !== null)}
      onOpenChange={(next) => !next && !busy && onClose()}
      onOpenChangeComplete={(next) => !next && onClosed()}
    >
      <PopupFrame finalFocus={finalFocus}>
        {rank &&
          ownership &&
          (!asked && ownership.permanent ? (
            <Popup icon={faCheck} tone="primary" title="Ez a rang már örökre a tiéd." body={rank.name}>
              <PopupClose />
            </Popup>
          ) : !asked && seasonOver(rank, now) ? (
            <Popup icon={faXmark} tone="danger" title="Ez a rang már nem vásárolható." body={`${rank.name} · a szezon véget ért.`}>
              <PopupClose />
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
              <PopupClose />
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
                  {typeof balance === 'number' && !attempt?.unsure && (
                    <span>Utána {countFormat.format(balance - price)} rúnád marad.</span>
                  )}
                  <Expiry ownership={ownership} days={days} now={now} />
                  <span className="mt-1 font-semibold text-foreground">A vásárlás nem visszavonható.</span>
                </>
              }
            >
              <PopupChoice busy={busy} busyLabel="Vásárlás…" message={attempt?.message} onConfirm={confirm} />
            </Popup>
          ))}
      </PopupFrame>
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
