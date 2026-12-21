import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useLocation } from 'react-router'

import { PlayerHead } from '@/components/app/PlayerHead'
import { RailMenu, RailMenuLink, railMenuRow } from '@/components/app/railItems'
import { ACCOUNT_NAV, isActive, MANAGEMENT_NAV } from '@/config/nav'
import { useAccount, useLogout } from '@/features/auth/queries'
import { useManagementLogout, useManagementPresence } from '@/features/management/signIn/api'
import { ManagementLogoutItem } from '@/features/management/signIn/ManagementLogoutItem'
import { useOpenManagement } from '@/features/management/signIn/useOpenManagement'
import { cn } from '@/lib/utils'

/**
 * The player's head at the bottom of the rail: it opens the account menu (Management, Management kilépés, Beállítások,
 * Kijelentkezés). The rail shows no name, so the player's name heads the menu.
 */
export function AccountMenu() {
  const { data: account } = useAccount()
  const onSettings = isActive(ACCOUNT_NAV, useLocation().pathname)
  const logout = useLogout()
  const openManagement = useOpenManagement()
  // A live grant (a peek that never slides it): the way out shows under the way in (owner, 2026-12-01).
  const managementSignedIn = useManagementPresence()
  const managementLogout = useManagementLogout()

  return (
    // The head gets the open-page look on Beállítások;
    // aria-current stays on the Beállítások row: a menu trigger is not a page link.
    <RailMenu
      label="Fiók menü"
      current={onSettings}
      // 44 px with 6 px corners, like the rail's other heads.
      trigger={<PlayerHead name={account?.display_name} className="size-11 rounded-[6px]" />}
    >
      {/* Base UI hides the label from screen readers and names the group with it, so the rows are read as the player's. */}
      <MenuPrimitive.Group>
        <MenuPrimitive.GroupLabel className="truncate px-3 pt-1.5 pb-2 font-bold text-foreground">
          {account?.display_name}
        </MenuPrimitive.GroupLabel>
        {account?.can_manage && (
          <RailMenuLink
            item={MANAGEMENT_NAV}
            // The router's link, like every other page (owner, 2026-11-23: no full reload); the click
            // asks first (useOpenManagement) and goes to Google only when there is no live grant.
            onClick={openManagement}
          />
        )}
        {/* Only while signed in to Management, under its row (owner, 2026-11-26; 2026-12-01 beside it, not instead). */}
        {managementSignedIn && <ManagementLogoutItem logout={managementLogout} />}
        <RailMenuLink item={{ ...ACCOUNT_NAV, label: 'Beállítások' }} current={onSettings} />
        {/* Logged out: the guard sends the player to the login page. */}
        <MenuPrimitive.Item
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
          className={cn(
            railMenuRow,
            'group text-foreground data-disabled:opacity-60 data-highlighted:bg-danger/10 data-highlighted:text-danger',
          )}
        >
          <FontAwesomeIcon icon={faRightFromBracket} className="size-3.75 text-muted-foreground group-data-highlighted:text-danger" aria-hidden="true" />
          {logout.isPending ? 'Kijelentkezés…' : 'Kijelentkezés'}
        </MenuPrimitive.Item>
      </MenuPrimitive.Group>
    </RailMenu>
  )
}
