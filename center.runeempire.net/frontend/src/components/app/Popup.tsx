import type { IconDefinition } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type ReactNode, useRef } from 'react'

import { AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { cn } from '@/lib/utils'

const buttonLook =
  'flex min-h-12 items-center justify-center rounded-full border-0 px-4 text-[15px] font-extrabold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-card'

const tones = {
  primary: 'border-primary/45 text-primary',
  danger: 'border-danger/45 text-danger',
}

/**
 * The centred frame of a popup that asks about runes (a rank purchase, a transfer), inside an AlertDialog. The popup itself
 * takes the focus, not its first button: the Enter that opened it, held down, would press Igen and spend the runes unasked.
 */
export function PopupFrame({ finalFocus, children }: { finalFocus?: () => HTMLElement | true; children: ReactNode }) {
  const popup = useRef<HTMLDivElement>(null)
  return (
    <AlertDialogContent
      ref={popup}
      initialFocus={popup}
      finalFocus={finalFocus}
      className="justify-items-center gap-5 px-6 pt-8 pb-6 text-center sm:max-w-100"
    >
      {children}
    </AlertDialogContent>
  )
}

/** The popup's body: the icon in a circle, the question, its details, then its buttons. */
export function Popup({
  icon,
  tone,
  title,
  body,
  children,
}: {
  icon: IconDefinition
  tone: keyof typeof tones
  /** Text, or a QuestionTitle when the title changes while the popup is open. */
  title: ReactNode
  body: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <span aria-hidden="true" className={cn('popup-icon flex size-18 items-center justify-center rounded-full border-4', tones[tone])}>
        <FontAwesomeIcon icon={icon} className="size-8" />
      </span>
      <div className="flex flex-col items-center gap-2">
        <AlertDialogTitle className="text-2xl leading-tight text-balance wrap-anywhere max-[359px]:text-xl">{title}</AlertDialogTitle>
        <AlertDialogDescription render={<div />} className="flex flex-col items-center gap-1 text-sm text-pretty text-muted-foreground">
          {body}
        </AlertDialogDescription>
      </div>
      {children}
    </>
  )
}

/**
 * The popup's quiet lines (what is left, the expiry) or, in their place, what went wrong: the buttons under it stay where
 * they are. Two lines are always kept for it.
 */
export function PopupNote({ message, children }: { message?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-col items-center justify-center gap-1">
      {message ? (
        <p role="alert" className="font-medium text-danger">
          {message}
        </p>
      ) : (
        children
      )}
    </div>
  )
}

/** The title once nobody knows how a sent purchase or transfer ended. */
const UNSURE = 'Nem tudjuk, sikerült-e'

/**
 * The title of a popup that sends runes: the question, or UNSURE once nobody knows how it ended. The one not shown
 * lies invisibly in the same grid cell (a pseudo-element, like ButtonLabel), so the title keeps the taller one's height
 * and the buttons stay put under the finger when the answer comes.
 */
export function QuestionTitle({ question, unsure }: { question: string; unsure: boolean }) {
  return (
    <span data-other={unsure ? question : UNSURE} className="grid after:invisible after:content-[attr(data-other)] after:[grid-area:1/1]">
      <span className="[grid-area:1/1]">{unsure ? UNSURE : question}</span>
    </span>
  )
}

/** "Igen v Mégse" (owner, 2026-11-17): Igen first, green; Mégse red. */
export function PopupChoice({
  busy,
  busyLabel,
  onConfirm,
}: {
  busy: boolean
  /** On Igen while it runs. */
  busyLabel: string
  onConfirm: () => void
}) {
  return (
    <div className="grid w-full grid-cols-2 gap-3">
      <button
        type="button"
        // Not `disabled`: the browser would drop the focus while it runs, and a keyboard player would have to find it again.
        aria-disabled={busy}
        onClick={() => !busy && onConfirm()}
        className={cn(buttonLook, 'bg-ok text-background hover:bg-ok/85 aria-disabled:cursor-not-allowed aria-disabled:bg-ok aria-disabled:opacity-50')}
      >
        {busy ? busyLabel : 'Igen'}
      </button>
      <AlertDialogCancel
        variant="ghost"
        disabled={busy}
        className={cn(buttonLook, 'h-auto bg-danger text-background hover:bg-danger/85 hover:text-background')}
      >
        Mégse
      </AlertDialogCancel>
    </div>
  )
}

/** The only button of a popup that cannot go on (too few runes, the season over). */
export function PopupClose() {
  return (
    <AlertDialogCancel variant="ghost" className={cn(buttonLook, 'h-12 w-full bg-raised text-foreground hover:bg-raised/80')}>
      Bezárás
    </AlertDialogCancel>
  )
}
