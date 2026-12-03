import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ComponentProps } from 'react'

import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

import { dialogClass, dialogCloseClass, dialogHeaderClass, dialogTitleClass } from './look'
import { RankLivePreview } from './RankLivePreview'

type RankPreviewDialogProps = ComponentProps<typeof RankLivePreview> & {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * The rank editor's "Előnézet" popup (artboards RangElonezet, MobilRangElonezet; 2026-12-03 restyle): a `ui/dialog`
 * 440 px wide, titled "Előnézet", holding the shop's real card built from the typed values (RankLivePreview; the popup
 * is its frame). The form opens it from its bottom bar and keeps every typed value while it is open. Rendered
 * beside the <form>, never in it: Enter on the card's duration switch must not submit the form. `grid-cols-1`
 * (minmax(0, 1fr)) keeps the card's one-line in-game row from widening the popup on a narrow phone (like the 2FA
 * wizard, frontend review V9/V10).
 */
export function RankPreviewDialog({ open, onOpenChange, ...preview }: RankPreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className={cn(dialogClass, 'grid-cols-1 sm:max-w-110')}>
        <div className={dialogHeaderClass}>
          <DialogTitle className={dialogTitleClass}>Előnézet</DialogTitle>
          <DialogClose aria-label="Bezárás" className={dialogCloseClass}>
            <FontAwesomeIcon icon={faXmark} className="size-4.5" aria-hidden="true" />
          </DialogClose>
        </div>
        <RankLivePreview {...preview} />
      </DialogContent>
    </Dialog>
  )
}
