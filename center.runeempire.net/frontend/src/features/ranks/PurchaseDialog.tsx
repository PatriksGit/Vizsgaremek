import { faCheck, faQuestion, faXmark } from '@fortawesome/free-solid-svg-icons'
import { useRef, useState } from 'react'

import { Popup, PopupChoice, PopupClose, PopupFrame } from '@/components/app/Popup'
import { AlertDialog } from '@/components/ui/alert-dialog'
import type { useUnanswered } from '@/features/runes/unanswered'
import { useHere } from '@/hooks/useHere'
import { budapestDay, countFormat } from '@/lib/budapest'
import { isRefusal } from '@/lib/refusal'
import { toastMessage } from '@/lib/toastError'

import { type MyRank, type Rank, useBuyRank } from './api'
import { addDays, durationText, isExtending, isForGood, type Ownership, ownershipOf, seasonOver } from './dates'

type PurchaseDialogProps = {
  /** The rank being bought; null keeps the dialog shut. */
  rank: Rank | null
  /** The duration whose button was pressed; null: for good. */
  days: number | null
  /** This purchase's id: every press of Igen sends the same one, so it is charged once (useBuyRank). */
  purchaseId: string
  /** The player's ranks; undefined when they are not read. */
  mine: MyRank[] | undefined
  /** The player's runes: undefined while loading, null when they cannot be read. */
  balance: number | null | undefined
  now: Date
  onClose: () => void
  /** The purchases nobody told the end of: this one is in it from Igen until a definite answer. */
  unanswered: ReturnType<typeof useUnanswered<SentPurchase>>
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

/** What the popup knew when Igen was pressed. Sent again, it is the purchase the player said yes to: the same price. */
export type SentPurchase = {
  /** The purchase id. */
  id: string
  group: string
  days: number | null
  price: number
  balance: number | null | undefined
  ownership: Ownership
}

/** After a page refresh it comes from sessionStorage (useUnanswered), where a date is text. */
function readBack(sent: SentPurchase): SentPurchase {
  const { until } = sent.ownership
  return { ...sent, ownership: { ...sent.ownership, until: until && new Date(until) } }
}

/** What happened to a purchase since Igen was pressed. */
type Attempt = SentPurchase & {
  /** `unknown`: it was sent, and nobody told how it ended. `refused`: the server said no, nothing was taken. */
  state: 'sending' | 'unknown' | 'refused' | 'done'
  message?: string
  /** An earlier press may have taken the price already, so what is left cannot be told. */
  unsure: boolean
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
  unanswered,
  open,
  onSale,
  onClosed,
  finalFocus,
}: PurchaseDialogProps) {
  const { mutateAsync } = useBuyRank()
  // isPending updates only after a render: a double click must not send two requests.
  const sending = useRef(false)
  /** null once the player has left the shop: what the popup would have said is then a toast. */
  const here = useHere()
  const [last, setAttempt] = useState<Attempt | null>(null)
  // One that ended unknown is still unknown when its popup is opened again.
  const sentBefore = unanswered.writes.find((one) => one.id === purchaseId)
  const earlier: Attempt | null = sentBefore
    ? { ...readBack(sentBefore), state: 'unknown', message: UNKNOWN_OUTCOME, unsure: true }
    : null
  const attempt = last?.id === purchaseId ? last : earlier
  const asked = attempt !== null && attempt.state !== 'refused' ? attempt : null
  const busy = attempt?.state === 'sending'

  const price = asked?.price ?? rank?.prices.find((option) => option.days === days)?.runes ?? 0
  const balance = asked ? asked.balance : balanceNow
  const ownership = asked?.ownership ?? (rank && ownershipOf(rank, mine, now))
  const extending = days !== null && ownership !== null && isExtending(ownership)
  const missing = typeof balance === 'number' ? price - balance : 0

  // Awaited, not mutate()'s callbacks: those do not run once the player has left the page.
  const confirm = async () => {
    if (!rank || !ownership || sending.current) return
    sending.current = true
    const afterUnknown = attempt?.state === 'unknown'
    const sent = { id: purchaseId, group: rank.group, days, price, balance, ownership }
    setAttempt({ ...sent, state: 'sending', unsure: afterUnknown })
    unanswered.add(sent)
    try {
      await mutateAsync({ rank, days, price, purchaseId, again: afterUnknown })
      unanswered.remove(purchaseId)
      setAttempt({ ...sent, state: 'done', unsure: afterUnknown })
      onClose()
    } catch (error) {
      if (!isRefusal(error, afterUnknown, 'ranks.purchase_busy')) {
        setAttempt({ ...sent, state: 'unknown', message: UNKNOWN_OUTCOME, unsure: true })
        if (here.current === null) toastMessage('Nem tudjuk, hogy a vásárlás sikerült-e. Nézd meg a Naplót.')
        return
      }
      unanswered.remove(purchaseId)
      const message = error.fieldErrors.purchase_id || error.message
      setAttempt({ ...sent, state: 'refused', message, unsure: false })
      if (here.current === null) toastMessage(message)
    } finally {
      sending.current = false
    }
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
          (!asked && isForGood(ownership) ? (
            <Popup
              icon={faCheck}
              tone="primary"
              title={ownership.permanent ? 'Ez a rang már örökre a tiéd.' : 'Ezt a rangot már megvetted örökre.'}
              body={ownership.permanent ? rank.name : `${rank.name} · hamarosan megkapod a szerveren.`}
            >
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
                  <span>{`${rank.name} · ${durationText(days)} · ${countFormat.format(price)} rúna`}</span>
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
                  <span>{`${rank.name} · ${durationText(days)}`}</span>
                  <span className="text-2xl font-extrabold text-foreground">{countFormat.format(price)} rúna</span>
                  {typeof balance === 'number' && !attempt?.unsure && (
                    <span>Utána {countFormat.format(balance - price)} rúnád marad.</span>
                  )}
                  <Expiry ownership={ownership} days={days} now={now} />
                  <span className="mt-1 font-semibold text-foreground">A vásárlás nem visszavonható.</span>
                </>
              }
            >
              <PopupChoice busy={busy} busyLabel="Vásárlás…" message={attempt?.message} onConfirm={() => void confirm()} />
            </Popup>
          ))}
      </PopupFrame>
    </AlertDialog>
  )
}

/**
 * The rank's new expiry; only that the days add up while the one it has now is not known. Bought for good it has none,
 * and it takes the place of the days they have (RuneWeb removes the timed rank).
 */
function Expiry({ ownership, days, now }: { ownership: Ownership; days: number | null; now: Date }) {
  if (days === null) {
    return <span>{isExtending(ownership) ? 'A mostani, lejáró rangod helyett örökre a tiéd lesz.' : 'Nem jár le, örökre a tiéd lesz.'}</span>
  }
  if (ownership.unknown) return <span>Ha már megvan ez a rangod, a napok hozzáadódnak.</span>
  if (ownership.pending) return <span>A napok hozzáadódnak ahhoz, amit már megvettél.</span>
  return (
    <span>
      {ownership.until ? 'Új lejárat' : 'Lejárat'}:{' '}
      <strong className="text-foreground">{budapestDay(addDays(ownership.until ?? now, days))}</strong>
    </span>
  )
}
