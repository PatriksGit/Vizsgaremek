import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'

type SubmitButtonProps = {
  icon: IconDefinition
  disabled: boolean
  /** What it does, or what it is doing while the request runs ("Mentés…"). */
  children: ReactNode
}

/**
 * The full-width submit button of every form on the login card; its own margin keeps it clear of the last field's error.
 * Its text may wrap and make it taller: with large browser text on a phone it stuck out of the button on both sides.
 */
export function SubmitButton({ icon, disabled, children }: SubmitButtonProps) {
  return (
    // It keeps the keyboard focus while it sends: after a refusal the next Tab goes on from here, not from the page's top.
    <Button
      type="submit"
      disabled={disabled}
      focusableWhenDisabled
      className="mt-2 h-auto min-h-11 w-full rounded-[10px] py-1.5 text-base font-semibold whitespace-normal"
    >
      <FontAwesomeIcon icon={icon} aria-hidden="true" />
      {children}
    </Button>
  )
}
