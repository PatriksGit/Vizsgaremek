import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { ButtonLabel } from '@/components/app/ButtonLabel'
import { FitLine } from '@/components/app/FitLine'
import { PageTitle } from '@/components/app/PageTitle'
import { CardTitle, panelLook } from '@/components/app/Panel'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Button } from '@/components/ui/button'
import type { Account } from '@/features/auth/api'
import { useAccount, useLogout } from '@/features/auth/queries'
import { enterAfter } from '@/lib/motion'
import { NO_DATA } from '@/lib/noData'
import { cn } from '@/lib/utils'

import { ManagementRows } from './ManagementRows'
import { PasswordRow } from './PasswordRow'
import { TwoFactorRow } from './TwoFactorRow'

/**
 * Beállítások (owner, 2026-11-22: the modern account page pattern): the
 * player on top, then one Biztonság card with a row per way of logging in.
 */
export function AccountPage() {
  // RequireAccount renders this page only for a logged-in player.
  const account = useAccount().data!

  return (
    <div className="mx-auto flex w-full max-w-220 flex-col gap-5 lg:mt-6">
      <PageTitle>Beállítások</PageTitle>

      <ProfileCard account={account} />

      <section aria-labelledby="security-title" style={enterAfter(200)} className="content-in flex flex-col gap-3">
        <CardTitle id="security-title">Biztonság</CardTitle>
        <div className={cn(panelLook, 'p-0 *:border-border *:not-first:border-t')}>
          <PasswordRow username={account.username} />
          <TwoFactorRow enabled={account.two_factor_enabled} />
          <ManagementRows canManage={account.can_manage} />
        </div>
      </section>

      <LogoutButton />
    </div>
  )
}

/** The player: their head, name and own e-mail address. */
function ProfileCard({ account }: { account: Account }) {
  return (
    <section aria-label="Profil" style={enterAfter(150)} className={cn(panelLook, 'content-in flex items-center gap-4 max-md:px-5 md:gap-5')}>
      <PlayerHead name={account.display_name} className="size-14 flex-none md:size-16" />
      <div className="flex min-w-0 flex-col gap-0.5">
        {/* One line like the overview's name, shrunk instead of cut; the address wraps anywhere, never "…" (VI-9). */}
        <p className="font-heading text-xl font-bold text-foreground md:text-2xl">
          <FitLine>{account.display_name}</FitLine>
        </p>
        <p className="text-sm wrap-anywhere text-muted-foreground">
          {account.email ?? NO_DATA}
        </p>
      </div>
    </section>
  )
}

/** On phones the only way out: the rail's account menu is a desktop thing. */
function LogoutButton() {
  const logout = useLogout()

  return (
    <Button
      variant="outline"
      size="pill"
      // Logged out: the guard sends the player to the login page.
      onClick={() => logout.mutate()}
      disabled={logout.isPending}
      style={enterAfter(300)}
      className="content-in self-start max-sm:w-full hover:border-redstone/40 hover:bg-redstone/10 hover:text-redstone md:hidden"
    >
      <FontAwesomeIcon icon={faRightFromBracket} aria-hidden="true" />
      <ButtonLabel text="Kijelentkezés" busyText="Kijelentkezés…" busy={logout.isPending} />
    </Button>
  )
}
