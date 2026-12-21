import type { ReactNode, Ref } from 'react'

import { DialogDescription, DialogTitle, DialogX } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

/**
 * The top row of every popup with an X (2FA setup, Management's popups): the title, an optional line under it or a count
 * beside it, and the 44 px X level with them. It stays in sight while a tall popup scrolls on a phone. The DialogContent
 * around it has `p-0 gap-0` and no corner X of its own.
 */
export function PopupHeader({
  title,
  titleRef,
  description,
  beside,
}: {
  title: string
  /** For a popup whose focus starts on its title. */
  titleRef?: Ref<HTMLHeadingElement>
  description?: string
  beside?: ReactNode
}) {
  return (
    <div className="sticky top-0 z-10 flex min-h-19 items-center justify-between gap-3 border-b border-border bg-card py-4 pr-4 pl-6">
      <div className={cn('flex min-w-0', description ? 'flex-col gap-1' : 'items-center gap-2.5')}>
        <DialogTitle ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="wrap-anywhere text-foreground outline-none">
          {title}
        </DialogTitle>
        {description && <DialogDescription className="text-[13px] wrap-anywhere">{description}</DialogDescription>}
        {beside}
      </div>
      <DialogX />
    </div>
  )
}
