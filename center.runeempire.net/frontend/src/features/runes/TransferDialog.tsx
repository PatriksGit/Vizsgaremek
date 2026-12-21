import { faQuestion } from '@fortawesome/free-solid-svg-icons'

import { PlayerHead } from '@/components/app/PlayerHead'
import { Popup, PopupChoice, PopupFrame, PopupNote, TitleWithRoom } from '@/components/app/Popup'
import { AlertDialog } from '@/components/ui/alert-dialog'
import { countFormat } from '@/lib/budapest'

import type { RuneTransfer } from './api'

/** No answer, or a server error: the runes may have gone. Pressing Igen again is safe (the transfer's id). */
const UNKNOWN_OUTCOME = 'Nem kaptunk biztos választ. Nyomd meg újra az Igent: kétszer biztosan nem küldjük el.'

const QUESTION = 'Biztosan elküldöd?'
/** The title once nobody knows how a sent transfer ended. */
const UNSURE = 'Nem tudjuk, sikerült-e'

/** What the popup asks about: the checked values, the balance when it opened, and whether it was sent already with no answer. */
export type Asked = RuneTransfer & { balance: number | null | undefined; unknown: boolean }

type TransferDialogProps = {
  /** Kept while the popup closes; null before the first one. */
  asked: Asked | null
  open: boolean
  /** The transfer is being sent: the popup cannot be closed. */
  busy: boolean
  onConfirm: () => void
  onClose: () => void
  finalFocus: () => HTMLElement | true
}

/** The popup that asks before the runes go. An unknown outcome stays in it, so Igen can be pressed again. */
export function TransferDialog({ asked, open, busy, onConfirm, onClose, finalFocus }: TransferDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <PopupFrame finalFocus={finalFocus}>
        {asked && (
          <Popup
            icon={faQuestion}
            tone="primary"
            title={<TitleWithRoom shown={asked.unknown ? UNSURE : QUESTION} other={asked.unknown ? QUESTION : UNSURE} />}
            body={
              <>
                <span className="mt-2 text-3xl font-extrabold text-foreground">{countFormat.format(asked.amount)} rúna</span>
                <span className="my-1 flex max-w-full items-center gap-2">
                  <span className="sr-only">Címzett:</span>
                  <PlayerHead name={asked.recipient} className="size-7 shrink-0 rounded-md" />
                  <span className="min-w-0 text-base font-bold wrap-anywhere text-foreground">{asked.recipient}</span>
                </span>
                <PopupNote message={asked.unknown && !busy ? UNKNOWN_OUTCOME : undefined}>
                  {!asked.unknown && typeof asked.balance === 'number' && (
                    <span>Utána {countFormat.format(asked.balance - asked.amount)} rúnád marad.</span>
                  )}
                </PopupNote>
                <span className="mt-1 font-semibold text-foreground">Az átutalás nem visszavonható.</span>
              </>
            }
          >
            <PopupChoice busy={busy} busyLabel="Küldés…" onConfirm={onConfirm} />
          </Popup>
        )}
      </PopupFrame>
    </AlertDialog>
  )
}
