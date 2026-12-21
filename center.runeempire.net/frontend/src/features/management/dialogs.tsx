import { useRef, type ReactNode } from 'react'

import { ButtonLabel } from '@/components/app/ButtonLabel'
import { PopupHeader } from '@/components/app/PopupHeader'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

import { dangerButtonClass, goldButtonClass, secondaryButtonClass } from './look'

/**
 * A Management popup (`ui/dialog`; artboards AzonosIp, RangElonezet): no padding or gap of its own; the site's
 * PopupHeader (`description` under the title, or `beside` it, such as a count), then the body. `className` sets the width. No overflow class: the body's own
 * overflow-y-auto keeps a tall popup scrolling on a short phone (and clips the corners). One column as wide as the popup
 * (grid-cols-1) -- why: the grid's auto column grew with its widest word or row, so at a large text size the content
 * stuck out of the popup on both sides.
 */
export function PopupDialog({
  title,
  description,
  beside,
  open,
  onOpenChange,
  className,
  children,
}: {
  title: string
  description?: string
  beside?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  className?: string
  children: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className={cn('grid-cols-1 gap-0 p-0 shadow-2xl', className)}>
        <PopupHeader title={title} description={description} beside={beside} />
        {children}
      </DialogContent>
    </Dialog>
  )
}

/**
 * A "Biztosan?" confirm (`ui/alert-dialog`): the title, `description` (or `children`, a description of its own),
 * Mégse and the action's button ("<action>…" while pending). It cannot be closed while pending. `onConfirm` gives back
 * the promise of its request: until that ends, another press does nothing. One column as wide as the popup, and the
 * buttons wrap under each other when they do not fit beside (a large text size, PopupDialog's why).
 */
export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  children,
  action,
  danger = false,
  pending,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: string
  children?: ReactNode
  action: string
  danger?: boolean
  pending: boolean
  onConfirm: () => Promise<void>
}) {
  // `pending` updates only after a render: a double click must not send twice.
  const sending = useRef(false)
  const popup = useRef<HTMLDivElement>(null)

  async function confirm() {
    // Closed: its exit animation still shows the button for a moment, and a second press would send again.
    if (!open || sending.current) return
    sending.current = true
    // The popup holds the focus while it runs: the disabled button would drop it out of the popup, a focusable one
    // would take a held Enter again after the answer.
    popup.current?.focus()
    try {
      await onConfirm()
    } finally {
      sending.current = false
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && !pending && onClose()}>
      <AlertDialogContent ref={popup} className="grid-cols-1 gap-4 p-6 text-left sm:max-w-115">
        <AlertDialogTitle className="wrap-anywhere">{title}</AlertDialogTitle>
        {description && <AlertDialogDescription className="text-soft wrap-anywhere">{description}</AlertDialogDescription>}
        {children}
        <div className="flex flex-wrap justify-end gap-2.5">
          <AlertDialogCancel variant="outline" disabled={pending} className={secondaryButtonClass}>
            Mégse
          </AlertDialogCancel>
          <Button type="button" onClick={() => void confirm()} disabled={pending} className={danger ? dangerButtonClass : goldButtonClass}>
            <ButtonLabel text={action} busyText={`${action}…`} busy={pending} />
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
