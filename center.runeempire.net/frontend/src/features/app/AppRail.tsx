import { useLocation } from 'react-router'

import { Rail, RailLogo } from '@/components/app/Rail'
import { RailGroup, RailLink } from '@/components/app/railItems'
import { isActive, isNavGroup, NAV, PAGES } from '@/config/nav'

import { AccountMenu } from './AccountMenu'

/**
 * Wide screens: the player site's menu as the icon rail. The logo leads home, then NAV's pages (Rúnák opens its panel
 * to the right), and at the bottom the player's head with the account menu. Phones get the tab bar instead (MobileTabBar).
 */
export function AppRail() {
  const { pathname } = useLocation()

  // Only the menu everyone sees: Management has its own frame (ManagementFrame), reached from the account menu.
  return (
    <Rail label="Főmenü" logo={<RailLogo to={PAGES.home} />} footer={<AccountMenu />}>
      {NAV.map((item) =>
        isNavGroup(item) ? (
          <RailGroup key={item.label} item={item} current={isActive(item, pathname)} />
        ) : (
          <RailLink key={item.label} item={item} current={isActive(item, pathname)} />
        ),
      )}
    </Rail>
  )
}
