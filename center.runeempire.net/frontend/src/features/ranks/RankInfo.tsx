import { faCircleQuestion } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { focusRing } from '@/components/app/interactive'
import { PopupHeader } from '@/components/app/PopupHeader'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

/** No rank is named here (owner, 2026-12-19): which ones are for good can change in Management at any time. */
const FACTS: { title: string; text?: string }[] = [
  { title: 'A nagyobb rang mindent tud, amit a kisebbek.' },
  {
    title: 'Az idő összeadódik.',
    text: 'Ha ugyanabból a rangból veszel 30 napot, majd még 60-at, összesen 90 napig lesz meg.',
  },
  { title: 'Az örök rang nem jár le.', text: 'Ezért csak egyszer kell megvenni.' },
]

/** How ranks work, in the rank shop's balance bar (owner, 2026-12-19): a small button, so the cards stay at the top; on a phone only its icon, or a long balance would break in two. */
export function RankInfo() {
  return (
    <Dialog>
      <DialogTrigger
        className={cn(
          'ms-auto inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg text-[13px] font-semibold text-soft transition-colors hover:bg-raised hover:text-foreground sm:px-3',
          focusRing,
        )}
      >
        <FontAwesomeIcon icon={faCircleQuestion} className="size-5 text-muted-foreground sm:size-4" aria-hidden="true" />
        <span className="max-sm:sr-only">Hogyan működnek?</span>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="gap-0 p-0 sm:max-w-110">
        <PopupHeader title="Hogyan működnek a rangok?" />
        <ul className="flex flex-col gap-5 p-6">
          {FACTS.map((fact) => (
            <li key={fact.title} className="flex flex-col gap-1">
              <strong className="text-[0.9375rem] font-bold text-foreground">{fact.title}</strong>
              {fact.text && <span className="text-sm text-pretty text-muted-foreground">{fact.text}</span>}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
