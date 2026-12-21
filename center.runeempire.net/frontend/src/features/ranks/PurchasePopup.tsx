import { faCheck, faQuestion, faXmark } from '@fortawesome/free-solid-svg-icons'

import { Popup, PopupChoice, PopupClose, PopupNote, TitleWithRoom } from '@/components/app/Popup'
import { budapestDay, countFormat } from '@/lib/budapest'

import type { Rank } from './api'
import { addDays, durationText, seasonOver } from './dates'
import { isExtending, isForGood, type Ownership } from './ownership'

/** What the popup asks about. Once Igen was pressed it is kept: sent again, it is the purchase the player said yes to. */
export type SentPurchase = {
  /** The purchase id. */
  id: string
  group: string
  days: number | null
  price: number
  balance: number | null | undefined
  ownership: Ownership
}

/** What happened to a purchase since Igen was pressed. */
export type Attempt = {
  sent: SentPurchase
  /** `unknown`: it was sent, and nobody told how it ended. `refused`: the server said no, nothing was taken. */
  state: 'sending' | 'unknown' | 'refused' | 'done'
  message?: string
  /** An earlier press may have taken the price already, so what is left cannot be told. */
  unsure: boolean
}

/** The title once nobody knows how a sent purchase ended. */
const UNSURE = 'Nem tudjuk, sikerült-e'

type PurchasePopupProps = {
  rank: Rank
  offer: SentPurchase
  attempt: Attempt | null
  now: Date
  onConfirm: () => void
}

/**
 * What the purchase popup says: why the rank cannot be bought (Bezárás), or the question with the price and the expiry
 * (Igen / Mégse). Sent and not refused, it stays the question, whatever has changed since: its answer must be read.
 */
export function PurchasePopup({ rank, offer: { days, price, balance, ownership }, attempt, now, onConfirm }: PurchasePopupProps) {
  const sent = attempt !== null && attempt.state !== 'refused'
  const extending = days !== null && isExtending(ownership)
  const missing = typeof balance === 'number' ? price - balance : 0
  const question = `Biztosan szeretnéd ${extending ? 'meghosszabbítani' : 'megvásárolni'} a rangot?`

  if (!sent && isForGood(ownership)) {
    return (
      <Popup
        icon={faCheck}
        tone="primary"
        title={ownership.permanent ? 'Ez a rang már örökre a tiéd.' : 'Ezt a rangot már megvetted örökre.'}
        body={ownership.permanent ? rank.name : `${rank.name} · hamarosan megkapod a szerveren.`}
      >
        <PopupClose />
      </Popup>
    )
  }

  if (!sent && seasonOver(rank, now)) {
    return (
      <Popup icon={faXmark} tone="danger" title="Ez a rang már nem vásárolható." body={`${rank.name} · a szezon véget ért.`}>
        <PopupClose />
      </Popup>
    )
  }

  if (missing > 0) {
    return (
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
    )
  }

  return (
    <Popup
      icon={faQuestion}
      tone="primary"
      title={<TitleWithRoom shown={attempt?.unsure ? UNSURE : question} other={attempt?.unsure ? question : UNSURE} />}
      body={
        <>
          <span>{`${rank.name} · ${durationText(days)}`}</span>
          <span className="text-2xl font-extrabold text-foreground">{countFormat.format(price)} rúna</span>
          <PopupNote message={attempt?.message}>
            {typeof balance === 'number' && !attempt?.unsure && <span>Utána {countFormat.format(balance - price)} rúnád marad.</span>}
            <Expiry ownership={ownership} days={days} now={now} />
          </PopupNote>
          <span className="mt-1 font-semibold text-foreground">A vásárlás nem visszavonható.</span>
        </>
      }
    >
      <PopupChoice busy={attempt?.state === 'sending'} busyLabel="Vásárlás…" onConfirm={onConfirm} />
    </Popup>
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
