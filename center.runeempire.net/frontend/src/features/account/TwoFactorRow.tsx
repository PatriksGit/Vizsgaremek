import { faShieldHalved } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'

import { Pill } from '@/components/app/Pill'
import { Button } from '@/components/ui/button'
import { TOTP_LENGTH } from '@/features/auth/schemas'

import { SettingsRow } from './SettingsRow'
import { TwoFactorDisableDialog } from './TwoFactorDisableDialog'
import { TwoFactorSetupDialog } from './TwoFactorSetupDialog'

/** The 2FA row of the Biztonság card: on or off, and the one button that changes it. */
export function TwoFactorRow({ enabled }: { enabled: boolean }) {
  const [dialog, setDialog] = useState<'setup' | 'disable' | null>(null)

  return (
    <SettingsRow
      id="two-factor-title"
      icon={faShieldHalved}
      title="Kétlépcsős azonosítás"
      badge={
        <Pill tone={enabled ? 'ok' : 'quiet'} className="h-6 font-extrabold">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {enabled ? 'Bekapcsolva' : 'Kikapcsolva'}
        </Pill>
      }
      description={
        enabled
          ? 'A weboldalon és a szerveren is kérjük a kódot a hitelesítő appodból.'
          : `Belépéskor a jelszavad után egy ${TOTP_LENGTH}\u00a0jegyű kódot is kérünk a hitelesítő appodból. Így akkor sem tudnak belépni, ha valaki megszerzi a jelszavad.`
      }
      action={
        enabled ? (
          <Button
            variant="outline"
            size="pill"
            onClick={() => setDialog('disable')}
            className="border-danger/50 text-danger hover:bg-danger/10 hover:text-danger max-sm:w-full"
          >
            Kikapcsolás
          </Button>
        ) : (
          <Button size="pill" onClick={() => setDialog('setup')} className="max-sm:w-full">
            <FontAwesomeIcon icon={faShieldHalved} aria-hidden="true" />
            Bekapcsolás
          </Button>
        )
      }
    >
      <TwoFactorSetupDialog open={dialog === 'setup'} onClose={() => setDialog(null)} />
      <TwoFactorDisableDialog open={dialog === 'disable'} onClose={() => setDialog(null)} />
    </SettingsRow>
  )
}
