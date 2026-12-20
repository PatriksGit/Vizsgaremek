import type { ReactNode } from 'react'

import { Markdown } from '@/components/app/Markdown'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { DraftNotice } from '@/features/legal/DraftNotice'
import { type LegalTextId, legalTexts } from '@/features/legal/texts'

/**
 * Opens a legal document over the form instead of navigating away, so a
 * half-filled registration is not lost. The text is the same as on /jogi.
 */
export function LegalDialog({ id, children }: { id: LegalTextId; children: ReactNode }) {
  const { title, text } = legalTexts[id]
  return (
    <Dialog>
      <DialogTrigger className="rounded-sm font-medium text-primary underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        {children}
      </DialogTrigger>
      {/* One "Bezárás" for a screen reader: the bottom button, no corner X (review 2026-11-23 ui K4). */}
      <DialogContent
        showCloseButton={false}
        className="flex flex-col gap-5 overflow-hidden p-6 sm:max-w-160"
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {/* Only the text scrolls, so "Bezárás" stays in view; tabIndex: the arrow keys scroll it too. */}
        <div tabIndex={0} role="region" aria-label={title} className="-mx-6 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto border-y border-border px-6 py-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-inset">
          <DraftNotice id={id} />
          <Markdown>{text}</Markdown>
        </div>
        <DialogClose render={<Button variant="secondary" className="h-11 shrink-0 self-end rounded-[10px] px-4" />}>
          Bezárás
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
