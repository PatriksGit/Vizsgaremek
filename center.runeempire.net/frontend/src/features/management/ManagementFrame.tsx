import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { PlayerHead } from '@/components/app/PlayerHead'
import { Rail, RailLogo } from '@/components/app/Rail'
import { RailLink, RailMenu, railMenuRow } from '@/components/app/railItems'
import { SkipLink } from '@/components/app/SkipLink'
import { isManagementNavActive, MANAGEMENT_FRAME_NAV, MANAGEMENT_NAV } from '@/features/app/nav'
import { useAccount } from '@/features/auth/queries'
import { cn } from '@/lib/utils'

import { useManagementLogout } from './api'
import { ManagementLogoutItem } from './ManagementLogoutItem'
import { PhoneBar } from './PhoneBar'

/**
 * The manager's head at the bottom of the rail ("Management fiók"): its menu is headed by the manager's name and the
 * grant's Google address, then "Vissza a Centerbe" and "Management kilépés" (disabled while the logout is on its way).
 */
function ManagerMenu({ email, logout }: { email: string; logout: ReturnType<typeof useManagementLogout> }) {
  const account = useAccount().data
  return (
    // The same head as the player rail's (AccountMenu).
    <RailMenu label="Management fiók" trigger={<PlayerHead name={account?.display_name} className="size-11 rounded-[6px]" />}>
      {/* Base UI hides the label from screen readers and names the group with it, so the rows are read as the manager's. */}
      <MenuPrimitive.Group>
        <MenuPrimitive.GroupLabel className="flex min-w-0 flex-col px-3 pt-1.5 pb-2">
          <span className="truncate font-bold text-foreground">{account?.display_name}</span>
          {/* One line with "…" when it is too long (the menu is a fixed width); the whole address is in the title. */}
          <span title={email} className="truncate text-xs text-muted-foreground">
            {email}
          </span>
        </MenuPrimitive.GroupLabel>
        <MenuPrimitive.LinkItem
          closeOnClick
          render={<Link to="/" />}
          className={cn(railMenuRow, 'text-foreground data-highlighted:bg-sunken')}
        >
          <FontAwesomeIcon icon={faArrowLeft} className="size-3.75 text-muted-foreground" aria-hidden="true" />
          Vissza a Centerbe
        </MenuPrimitive.LinkItem>
        <ManagementLogoutItem logout={logout} />
      </MenuPrimitive.Group>
    </RailMenu>
  )
}

/**
 * The frame of every Management page (owner, 2026-12-01; restyled from the 2026-12-03 canvas, artboards Main and
 * MobilMain; the icon rail 2026-12-03): it replaces the app's layout on /management/*. From md the same icon rail as
 * the player site: the round logo (not a link, no name or kicker), the four pages as icons, and at the bottom the
 * manager's head, whose menu holds the name, the grant's address, "Vissza a Centerbe" and the way out.
 * Phones: a top bar (the logo with its kicker on the left, the menu button on the right) whose "Menü" opens the pages,
 * the way back and the way out under it. The app's rail, tab bar and footer are not there.
 *
 * `email` is the Google address of the grant, handed down by ManagementPage -- why: the frame never asks
 * /management/me itself; a second observer mounted later would ask again, and every ask slides the grant.
 */
export function ManagementFrame({ email, children }: { email: string; children: ReactNode }) {
  const logout = useManagementLogout()
  const { pathname } = useLocation()

  return (
    <div className="flex min-h-svh text-sm leading-[1.45]">
      <SkipLink />

      <Rail label={MANAGEMENT_NAV.label} logo={<RailLogo />} footer={<ManagerMenu email={email} logout={logout} />}>
        {MANAGEMENT_FRAME_NAV.map((item) => (
          <RailLink key={item.to} item={item} current={isManagementNavActive(item, pathname)} />
        ))}
      </Rail>

      <div className="flex min-w-0 flex-1 flex-col">
        <PhoneBar logout={logout} />
        <main id="tartalom" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          {/*
           * A column with a gap: the pages put their parts straight into it and fill its whole width and the rest of the
           * height, as drawn (a list card with flex-1 reaches down, an empty state centres in it).
           */}
          {/* Keyed by the path, so each page eases in once as it opens (view-in); a filter in the query keeps it. */}
          <div key={pathname} className="view-in flex w-full flex-1 flex-col gap-4 p-4 md:gap-5 md:px-8 md:pt-7 md:pb-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
