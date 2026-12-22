import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { KeyboardEvent } from 'react'

import { ButtonLabel } from '@/components/app/ButtonLabel'
import { FitLine } from '@/components/app/FitLine'
import { PageTitle } from '@/components/app/PageTitle'
import { CardTitle, Panel } from '@/components/app/Panel'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Button } from '@/components/ui/button'
import type { Account } from '@/features/auth/api'
import { useAccount, useLogout } from '@/features/auth/queries'
import { enterAfter } from '@/lib/motion'
import { NO_DATA } from '@/lib/noData'

import { ManagementRows } from './ManagementRows'
import { PasswordRow } from './PasswordRow'
import { TwoFactorRow } from './TwoFactorRow'

/** Enter held down is one press -- why: it went on to what took the focus next, past the QR step or into an empty form. */
function refuseHeldEnter(event: KeyboardEvent) {
  if (event.repeat && event.key === 'Enter') event.preventDefault()
}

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
        {/* The rows' popups too: React's events rise from them to here. */}
        <Panel onKeyDown={refuseHeldEnter} className="p-0 *:border-border *:not-first:border-t">
          <PasswordRow username={account.username} />
          <TwoFactorRow enabled={account.two_factor_enabled} />
          <ManagementRows canManage={account.can_manage} />
        </Panel>
      </section>

      <LogoutButton />
    </div>
  )
}

/** The player: their head, name and own e-mail address. */
function ProfileCard({ account }: { account: Account }) {
  return (
    <Panel as="section" aria-label="Profil" style={enterAfter(150)} className="content-in flex items-center gap-4 max-md:px-5 md:gap-5">
      <PlayerHead name={account.display_name} className="size-14 flex-none md:size-16" />
      <div className="flex min-w-0 flex-col gap-0.5">
        {/* One line like the overview's name, shrunk instead of cut; the address wraps anywhere, never "…". */}
        <p className="font-heading text-xl font-bold text-foreground md:text-2xl">
          <FitLine>{account.display_name}</FitLine>
        </p>
        <p className="text-sm wrap-anywhere text-muted-foreground">
          {account.email ?? NO_DATA}
        </p>
      </div>
    </Panel>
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
      focusableWhenDisabled
      style={enterAfter(300)}
      className="content-in self-start max-sm:w-full hover:border-redstone/40 hover:bg-redstone/10 hover:text-redstone md:hidden"
    >
      <FontAwesomeIcon icon={faRightFromBracket} aria-hidden="true" />
      <ButtonLabel text="Kijelentkezés" busyText="Kijelentkezés…" busy={logout.isPending} />
    </Button>
  )
}
