import { useRef, useState } from 'react'

import { PopupFrame } from '@/components/app/Popup'
import { AlertDialog } from '@/components/ui/alert-dialog'
import type { useUnanswered } from '@/features/runes/unanswered'
import { useHere } from '@/hooks/useHere'
import { isRefusal } from '@/lib/refusal'
import { toastMessage } from '@/lib/toastError'

import { type MyRank, type Rank, useBuyRank } from './api'
import { ownershipOf } from './ownership'
import { type Attempt, PurchasePopup, type SentPurchase } from './PurchasePopup'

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
const UNKNOWN_OUTCOME = 'Nem biztos, hogy a vásárlás sikerült. Nyomd meg újra az Igent: kétszer nem vonjuk le az árát.'

/** After a page refresh it comes from sessionStorage (useUnanswered), where a date is text. */
function readBack(sent: SentPurchase): SentPurchase {
  const { until } = sent.ownership
  return { ...sent, ownership: { ...sent.ownership, until: until && new Date(until) } }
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
  balance,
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
  const earlier: Attempt | null = sentBefore ? { sent: readBack(sentBefore), state: 'unknown', message: UNKNOWN_OUTCOME, unsure: true } : null
  const attempt = last?.sent.id === purchaseId ? last : earlier
  const busy = attempt?.state === 'sending'

  // As it was sent; before that, and after a refusal, as things stand now.
  const offer: SentPurchase | null =
    attempt !== null && attempt.state !== 'refused'
      ? attempt.sent
      : rank && {
          id: purchaseId,
          group: rank.group,
          days,
          price: rank.prices.find((option) => option.days === days)?.runes ?? 0,
          balance,
          ownership: ownershipOf(rank, mine, now),
        }

  // Awaited, not mutate()'s callbacks: those do not run once the player has left the page.
  const confirm = async () => {
    if (!rank || !offer || sending.current) return
    sending.current = true
    const afterUnknown = attempt?.state === 'unknown'
    setAttempt({ sent: offer, state: 'sending', unsure: afterUnknown })
    unanswered.add(offer)
    try {
      await mutateAsync({ rank, days, price: offer.price, purchaseId, again: afterUnknown })
      unanswered.remove(purchaseId)
      setAttempt({ sent: offer, state: 'done', unsure: afterUnknown })
      onClose()
    } catch (error) {
      if (!isRefusal(error, afterUnknown, 'ranks.purchase_busy')) {
        setAttempt({ sent: offer, state: 'unknown', message: UNKNOWN_OUTCOME, unsure: true })
        if (here.current === null) toastMessage('Nem tudjuk, hogy a vásárlás sikerült-e. Nézd meg a Naplót.')
        return
      }
      unanswered.remove(purchaseId)
      const message = error.fieldErrors.purchase_id || error.message
      setAttempt({ sent: offer, state: 'refused', message, unsure: false })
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
        {rank && offer && <PurchasePopup rank={rank} offer={offer} attempt={attempt} now={now} onConfirm={() => void confirm()} />}
      </PopupFrame>
    </AlertDialog>
  )
}
