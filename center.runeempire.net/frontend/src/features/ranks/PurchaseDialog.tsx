import { useRef, useState } from 'react'

import { PopupFrame } from '@/components/app/Popup'
import { AlertDialog } from '@/components/ui/alert-dialog'
import { useUnanswered } from '@/features/runes/unanswered'
import { useHere } from '@/hooks/useHere'
import { isRefusal } from '@/lib/refusal'
import { toastMessage } from '@/lib/toastError'

import { type MyRank, useBuyRank } from './api'
import { ownershipOf } from './ownership'
import { type Attempt, PurchasePopup, type SentPurchase } from './PurchasePopup'
import type { RankDialog } from './useRankDialog'

type PurchaseDialogProps = {
  /** The rank and the days being bought. */
  dialog: RankDialog
  /** This purchase's id: every press of Igen sends the same one, so it is charged once (useBuyRank). */
  purchaseId: string
  /** The same purchase, when an earlier popup sent it and its end was not known as this one opened. */
  sentBefore?: SentPurchase
  /** The player's ranks; undefined when they are not read. */
  mine: MyRank[] | undefined
  /** The player's runes: undefined while loading, null when they cannot be read. */
  balance: number | null | undefined
  now: Date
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
 * The popup of the buy button (owner, 2026-11-17): what it says is PurchasePopup's, what its Igen does is here. While the
 * purchase runs the popup cannot be closed; a success closes it; a refusal shows the server's reason; an unknown outcome
 * says so, and Igen may be pressed again. While it runs and after an unknown outcome it keeps the price, the balance and
 * the rank it asked with -- why: the purchase may be made, and the new balance would then say "Nincs elég rúnád" about a
 * rank just bought.
 *
 * An AlertDialog: no X in the corner and a tap beside it does not close it; only its buttons or Esc do.
 */
export function PurchaseDialog({ dialog, purchaseId, sentBefore, mine, balance, now, finalFocus }: PurchaseDialogProps) {
  const { rank, days } = dialog
  const { mutateAsync } = useBuyRank()
  /** This purchase is in it from Igen until a definite answer. */
  const unanswered = useUnanswered<SentPurchase>('purchases')
  // isPending updates only after a render: a double click must not send two requests.
  const sending = useRef(false)
  /** null once the player has left the shop: what the popup would have said is then a toast. */
  const here = useHere()
  const [last, setAttempt] = useState<Attempt | null>(null)
  // Unknown stays unknown while this popup is open, even if the first answer comes meanwhile: Igen asks for that same purchase.
  const earlier: Attempt | null = sentBefore ? { sent: readBack(sentBefore), state: 'unknown', message: UNKNOWN_OUTCOME, unsure: true } : null
  const attempt = last?.sent.id === purchaseId ? last : earlier
  const busy = attempt?.state === 'sending'
  // Off sale it closes by itself, but never once Igen was pressed: its answer must be read.
  const shown = dialog.open && (dialog.onSale || attempt !== null)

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
    // Not `shown`: the popup is fading out, after Mégse or an answer, and its Igen can still be pressed.
    if (!rank || !offer || !shown || sending.current) return
    sending.current = true
    const afterUnknown = attempt?.state === 'unknown'
    setAttempt({ sent: offer, state: 'sending', unsure: afterUnknown })
    const tries = unanswered.add(offer)
    try {
      await mutateAsync({ rank, days, price: offer.price, purchaseId, again: afterUnknown })
      unanswered.made(purchaseId)
      setAttempt({ sent: offer, state: 'done', unsure: afterUnknown })
      dialog.close()
    } catch (error) {
      if (!isRefusal(error, afterUnknown, 'ranks.purchase_busy')) {
        setAttempt({ sent: offer, state: 'unknown', message: UNKNOWN_OUTCOME, unsure: true })
        if (here.current === null) toastMessage('Nem tudjuk, hogy a vásárlás sikerült-e. Nézd meg a Naplót.')
        return
      }
      unanswered.refused(purchaseId, tries)
      const message = error.fieldErrors.purchase_id || error.message
      setAttempt({ sent: offer, state: 'refused', message, unsure: false })
      if (here.current === null) toastMessage(message)
    } finally {
      sending.current = false
    }
  }

  return (
    <AlertDialog
      open={shown}
      onOpenChange={(next) => !next && !busy && dialog.close()}
      onOpenChangeComplete={(next) => !next && dialog.closed()}
    >
      <PopupFrame finalFocus={finalFocus}>
        {rank && offer && <PurchasePopup rank={rank} offer={offer} attempt={attempt} now={now} onConfirm={() => void confirm()} />}
      </PopupFrame>
    </AlertDialog>
  )
}
