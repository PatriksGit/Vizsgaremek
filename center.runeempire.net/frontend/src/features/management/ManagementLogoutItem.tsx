import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { railMenuRow } from '@/components/app/railItems'
import { cn } from '@/lib/utils'

import { MANAGEMENT_LOGOUT_LABEL, type useManagementLogout } from './api'

/**
 * "Management kilépés" as a rail menu row: the player's account menu and the manager's menu both offer it. Disabled
 * while the logout is on its way, so a second click sends nothing.
 */
export function ManagementLogoutItem({ logout }: { logout: ReturnType<typeof useManagementLogout> }) {
  return (
    <MenuPrimitive.Item
      onClick={() => logout.mutate()}
      disabled={logout.isPending}
      className={cn(railMenuRow, 'text-foreground data-disabled:opacity-60 data-highlighted:bg-sunken')}
    >
      <FontAwesomeIcon icon={faRightFromBracket} className="size-3.75 text-muted-foreground" aria-hidden="true" />
      {MANAGEMENT_LOGOUT_LABEL}
    </MenuPrimitive.Item>
  )
}
