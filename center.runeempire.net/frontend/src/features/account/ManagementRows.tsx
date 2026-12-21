import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { Link } from 'react-router'

import { Button, buttonVariants } from '@/components/ui/button'
import { MANAGEMENT_NAV } from '@/config/nav'
import { MANAGEMENT_LOGOUT_LABEL, useManagementLogout, useManagementPresence } from '@/features/management/signIn/api'
import { useOpenManagement } from '@/features/management/signIn/useOpenManagement'
import { cn } from '@/lib/utils'

import { SettingsRow } from './SettingsRow'

/** Phones only: the way into Management and, while signed in to it, out of it. Wide screens have both in the rail's account menu. */
export function ManagementRows({ canManage }: { canManage: boolean }) {
  const openManagement = useOpenManagement()
  const managementSignedIn = useManagementPresence()
  const managementLogout = useManagementLogout()

  return (
    <>
      {canManage && (
        <div className="md:hidden">
          <SettingsRow
            id="management-title"
            icon={MANAGEMENT_NAV.icon}
            title={MANAGEMENT_NAV.label}
            description={
              // Never broken at its hyphen ("Google-" / "fiókkal" at 320-360 px). A span, not a
              // no-break hyphen (U+2011): neither Manrope nor Fraunces has that glyph, so it came from a fallback font.
              <>
                A szerver kezelőfelülete, <span className="whitespace-nowrap">Google-fiókkal</span> léphetsz be.
              </>
            }
            action={
              // The router's link, like the rail's account menu row: the click asks first and goes to Google only without a live grant.
              <Link
                to={MANAGEMENT_NAV.to}
                onClick={openManagement}
                // Shaped like the other rows' actions (PasswordRow, TwoFactorRow): full width under the text on phones.
                className={cn(buttonVariants({ variant: 'outline', size: 'pill' }), 'max-sm:w-full')}
              >
                Megnyitás
              </Link>
            }
          />
        </div>
      )}
      {managementSignedIn && (
        <div className="md:hidden">
          <SettingsRow
            id="management-logout-title"
            icon={faRightFromBracket}
            title="Management-belépés"
            description="Be vagy lépve a managementbe. Ha nem használod, magától is lejár."
            action={
              <Button
                type="button"
                variant="outline"
                size="pill"
                onClick={() => managementLogout.mutate()}
                disabled={managementLogout.isPending}
                className="max-sm:w-full"
              >
                {MANAGEMENT_LOGOUT_LABEL}
              </Button>
            }
          />
        </div>
      )}
    </>
  )
}
