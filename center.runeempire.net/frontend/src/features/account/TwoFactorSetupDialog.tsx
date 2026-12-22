import { faCheck } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

import { startTwoFactorSetup } from './api'
import { useFollowTwoFactorConflict } from './twoFactor'
import { TwoFactorSetupForm } from './TwoFactorSetupForm'

/**
 * Switching 2FA on (owner, 2026-11-22: a bigger, guided popup): 1. install an
 * app, 2. scan the QR code (or type the key), 3. type the app's code. The
 * server makes the secret when the popup opens; nothing is saved before the
 * code checks out.
 */
export function TwoFactorSetupDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const setup = useMutation({ mutationFn: startTwoFactorSetup, onError: useFollowTwoFactorConflict() })
  const [done, setDone] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)

  // Each opening starts a fresh setup (a new secret); the last one is forgotten on close. Asked here, not in the form:
  // StrictMode runs a new component's effects twice, which would ask for two secrets.
  const startSetup = setup.mutate
  useEffect(() => {
    if (open) startSetup()
  }, [open, startSetup])

  const reset = () => {
    setup.reset()
    setDone(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()} onOpenChangeComplete={(next) => !next && reset()}>
      {/* Focus starts on the title: on a phone, a button at the bottom scrolled the top out of view. */}
      <DialogContent
        initialFocus={titleRef}
        showCloseButton={done}
        className={cn('grid-cols-1 sm:max-w-2xl', done ? 'p-6' : 'gap-0 p-0')}
      >
        {done ? (
          <SetupDone onClose={onClose} />
        ) : (
          <TwoFactorSetupForm open={open} setup={setup} titleRef={titleRef} onClose={onClose} onDone={() => setDone(true)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Switched on: the success screen with Kész. */
function SetupDone({ onClose }: { onClose: () => void }) {
  // It replaces the code field that had the focus, which would fall out of the popup. The title,
  // not Kész: an Enter still held from the code must not close the screen unread.
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])

  return (
    <div role="status" className="flex flex-col items-center gap-4 px-2 pt-6 pb-2 text-center">
      <span aria-hidden="true" className="popup-icon flex size-18 items-center justify-center rounded-full bg-ok/15 ring-1 ring-ok/40 ring-inset">
        <FontAwesomeIcon icon={faCheck} className="size-8 text-ok" />
      </span>
      <DialogTitle ref={title} tabIndex={-1} className="px-[min(1.5rem,7.5vw)] text-2xl leading-tight wrap-anywhere outline-none">
        Kétlépcsős azonosítás bekapcsolva
      </DialogTitle>
      <DialogDescription className="max-w-100 text-sm leading-relaxed text-muted-foreground">
        Mostantól belépéskor a jelszavad mellett a hitelesítő appodban látható kódot is meg kell adnod, a weboldalon és a szerveren is.
      </DialogDescription>
      <Button onClick={onClose} size="pill-lg" className="mt-2 max-w-sm">
        Kész
      </Button>
    </div>
  )
}
