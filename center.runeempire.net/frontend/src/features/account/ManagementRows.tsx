import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { Link } from 'react-router'

import { Button, buttonVariants } from '@/components/ui/button'
import { MANAGEMENT_NAV } from '@/features/app/nav'
import { MANAGEMENT_LOGOUT_LABEL, useManagementLogout, useManagementPresence } from '@/features/management/api'
import { useOpenManagement } from '@/features/management/useOpenManagement'
import { cn } from '@/lib/utils'

import { SettingsRow } from './SettingsRow'

/** Phones only: the way into Management and out of it, which wide screens have in the rail's account menu. */
export function ManagementRows({ canManage }: { canManage: boolean }) {
  const openManagement = useOpenManagement()
  const managementSignedIn = useManagementPresence()
  const managementLogout = useManagementLogout()

  return (
    <>
      {/* The rail's account menu is a desktop thing: phones reach the management page from here. */}
      {canManage && (
        <div className="md:hidden">
          <SettingsRow
            id="management-title"
            icon={MANAGEMENT_NAV.icon}
            title={MANAGEMENT_NAV.label}
            description={
              // Never broken at its hyphen ("Google-" / "fiókkal" at 320-360 px, review 2026-11-24 VI-7). A span, not a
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
                // Shaped like the other rows' actions (PasswordRow, TwoFactorRow): full width under the text on phones (VI-10).
                className={cn(buttonVariants({ variant: 'outline', size: 'pill' }), 'max-sm:w-full')}
              >
                Megnyitás
              </Link>
            }
          />
        </div>
      )}
      {/* "Management kilépés" for phones, which have no rail account menu (owner, 2026-11-26), only while signed in to management. */}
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
