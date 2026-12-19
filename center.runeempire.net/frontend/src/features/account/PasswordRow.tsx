import { faKey } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { PasswordForm } from './PasswordForm'
import { SettingsRow } from './SettingsRow'

/**
 * The password row of the Biztonság card: "Jelszó módosítása" opens the form
 * under it (owner, 2026-11-22). Saving closes it again.
 */
export function PasswordRow({ username }: { username: string }) {
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const formBox = useRef<HTMLDivElement>(null)
  // Closed from inside the form: the focused Mégse / Mentés turns inert, so the keyboard goes back to the toggle.
  const refocusToggle = useRef(false)

  useEffect(() => {
    if (open || !refocusToggle.current) return
    refocusToggle.current = false
    toggle.current?.focus()
  }, [open])

  const close = () => {
    const focused = document.activeElement
    // body: the Mentés button that was focused got disabled while saving and lost the focus.
    refocusToggle.current = focused === document.body || Boolean(formBox.current?.contains(focused))
    setOpen(false)
  }

  return (
    <SettingsRow
      id="password-title"
      icon={faKey}
      title="Jelszó"
      description="Ezzel a jelszóval lépsz be a szerverre is."
      action={
        !open && (
          <Button ref={toggle} variant="outline" size="pill" onClick={() => setOpen(true)} className="max-sm:w-full">
            Jelszó módosítása
          </Button>
        )
      }
    >
      {/*
        Slides open and shut (owner, 2026-11-22: it jumped open): a grid row from 0fr to 1fr animates to the form's own
        height. Not Base UI's Collapsible: it started closing only ~400 ms after Mégse (Playwright). Closed, the form
        stays in the page but inert, so neither Tab nor a screen reader reaches it.
      */}
      <div
        ref={formBox}
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-250 ease-out motion-reduce:transition-none',
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        {/* 12 px of room each side, so the clip does not cut "Elfelejtetted?"'s 44 px tap area and focus ring on phones
            (review 2026-11-24 VI-14); the negative margin keeps the layout where it was. */}
        <div className="-mx-3 min-h-0 overflow-hidden px-3">
          <PasswordForm username={username} open={open} onClose={close} />
        </div>
      </div>
    </SettingsRow>
  )
}
