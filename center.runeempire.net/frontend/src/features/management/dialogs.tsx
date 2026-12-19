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
 * overflow-y-auto keeps a tall popup scrolling on a short phone (and clips the corners).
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
      <DialogContent showCloseButton={false} className={cn('gap-0 p-0 shadow-2xl', className)}>
        <PopupHeader title={title} description={description} beside={beside} />
        {children}
      </DialogContent>
    </Dialog>
  )
}

/**
 * A "Biztosan?" confirm (`ui/alert-dialog`): the title, `description` (or `children`, a description of its own),
 * Mégse and the action's button ("<action>…" while pending). It cannot be closed while pending. `onConfirm` gives back
 * the promise of its request: until that ends, another press does nothing.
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

  async function confirm() {
    if (sending.current) return
    sending.current = true
    try {
      await onConfirm()
    } finally {
      sending.current = false
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && !pending && onClose()}>
      <AlertDialogContent className="gap-4 p-6 text-left sm:max-w-115">
        <AlertDialogTitle className="wrap-anywhere">{title}</AlertDialogTitle>
        {description && <AlertDialogDescription className="text-soft wrap-anywhere">{description}</AlertDialogDescription>}
        {children}
        <div className="flex justify-end gap-2.5">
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
