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

/** The full-width submit button of every form on the login card; its own margin keeps it clear of the last field's error. */
export function SubmitButton({ icon, disabled, children }: SubmitButtonProps) {
  return (
    // It keeps the keyboard focus while it sends: after a refusal the next Tab goes on from here, not from the page's top.
    <Button
      type="submit"
      disabled={disabled}
      focusableWhenDisabled
      className="mt-2 h-11 w-full rounded-[10px] text-base font-semibold data-disabled:pointer-events-none"
    >
      <FontAwesomeIcon icon={icon} aria-hidden="true" />
      {children}
    </Button>
  )
}
