import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'

import { ButtonLabel } from '@/components/app/ButtonLabel'
import { Notice } from '@/components/app/Notice'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { CodeField } from '@/features/auth/CodeField'
import { TOTP_LENGTH } from '@/features/auth/schemas'
import { useCodeForm } from '@/features/auth/useCodeForm'

import { disableTwoFactor } from './api'
import { useFollowTwoFactorConflict, useSetTwoFactorEnabled } from './twoFactor'

/**
 * Switching 2FA off (the owner's design): a warning and a code from the app,
 * so a session left open on someone else's computer cannot do it alone.
 */
export function TwoFactorDisableDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const setTwoFactorEnabled = useSetTwoFactorEnabled()
  // A mutation, so a 401 reaches the MutationCache and forgets the account (src/queryClient.ts).
  const disable = useMutation({ mutationFn: disableTwoFactor, onError: useFollowTwoFactorConflict() })
  // Closing (Mégse, Esc) ends this opening at once: a wrong-code answer that arrives later shows nowhere.
  const { form: codeForm, submit: submitCode } = useCodeForm({
    active: open,
    send: async (code) => {
      await disable.mutateAsync(code)
      setTwoFactorEnabled(false)
      onClose()
      toast.success('A kétlépcsős azonosítás kikapcsolva.')
    },
  })

  const { isSubmitting } = codeForm.formState

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      onOpenChangeComplete={(next) => !next && codeForm.reset({ code: '' })}
    >
      {/* grid-cols-1 (minmax(0,1fr)), like the setup popup: with large browser text the widest child widened the column past
          the popup, and the code boxes and Kikapcsolás were cut on the right. */}
      <AlertDialogContent className="grid-cols-1 px-[min(1.5rem,7.5vw)] py-6 text-left sm:max-w-109">
        <form onSubmit={(event) => void submitCode(event)} noValidate className="flex flex-col gap-7">
          <AlertDialogTitle>Kétlépcsős azonosítás kikapcsolása</AlertDialogTitle>
          <Notice tone="warn">
            <AlertDialogDescription className="text-pretty wrap-anywhere text-foreground">
              Kikapcsolás után a fiókodat csak a jelszó védi. A megerősítéshez add meg a hitelesítő alkalmazásban látható kódot.
            </AlertDialogDescription>
          </Notice>
          <CodeField
            id="two-factor-disable-code"
            label={`${TOTP_LENGTH} jegyű kód`}
            length={TOTP_LENGTH}
            control={codeForm.control}
            disabled={isSubmitting}
            onComplete={() => void submitCode()}
          />
          <div className="flex flex-wrap justify-end gap-2.5">
            <AlertDialogCancel variant="outline" size="pill">
              Mégse
            </AlertDialogCancel>
            <Button type="submit" size="pill" disabled={isSubmitting} className="bg-danger px-[min(1.25rem,6.25vw)] text-background hover:bg-danger/85">
              <ButtonLabel text="Kikapcsolás" busyText="Kikapcsolás…" busy={isSubmitting} />
            </Button>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
