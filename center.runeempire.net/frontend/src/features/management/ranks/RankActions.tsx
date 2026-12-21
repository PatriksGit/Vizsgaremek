import { faEye } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'

import { ButtonLabel } from '@/components/app/ButtonLabel'
import { Button } from '@/components/ui/button'
import { goldButtonClass, secondaryButtonClass } from '@/features/management/shared/look'

/**
 * The bar at the bottom of both rank pages. It sticks to the window's bottom while the form is longer than the window
 * -- why: at 1440 x 900 Mentés and "Nem mentett változások" stood below the fold, so the one sign of unsaved text was
 * out of sight while typing. `data-sticky-actions`: index.css keeps a focused field clear of it.
 */
export function StickyActions({ children }: { children: ReactNode }) {
  return (
    <div
      data-sticky-actions=""
      className="sticky bottom-0 z-20 -mx-4 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:-mx-8 md:-mb-8 md:px-8"
    >
      {children}
    </div>
  )
}

/**
 * The bar's buttons (artboards RangSzerkeszto, UjRang): the page's own "Elvetés" (`discard`), "Előnézet" and the submit
 * button ("<submit>…" while busy), 10 px apart on the right; on phones one row of equal buttons across the width, 8 px
 * apart (MobilRangSzerkeszto, MobilUjRang). A button never gets narrower than its text (min-w-fit), so when they do
 * not fit beside each other (a large text size) they wrap -- why: equal flex-1 parts squeezed "Előnézet" under "Mentés".
 * The submit button and the edit page's "Elvetés" keep the keyboard focus while they are off (focusableWhenDisabled).
 */
export function RankActions({
  discard,
  openPreview,
  submit,
  busy,
  disabled = busy,
}: {
  discard: ReactNode
  openPreview: () => void
  submit: string
  busy: boolean
  disabled?: boolean
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2.5 max-md:w-full max-md:gap-2 max-md:*:min-w-fit max-md:*:flex-1 max-md:*:px-2">
      {discard}
      <Button type="button" variant="ghost" onClick={openPreview} className={secondaryButtonClass}>
        <FontAwesomeIcon icon={faEye} aria-hidden="true" />
        Előnézet
      </Button>
      <Button type="submit" disabled={disabled} focusableWhenDisabled className={goldButtonClass}>
        <ButtonLabel text={submit} busyText={`${submit}…`} busy={busy} />
      </Button>
    </div>
  )
}
