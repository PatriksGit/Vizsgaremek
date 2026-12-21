import { site } from '@/config/site'
import { PAGES } from '@/features/app/nav'
import type { Account } from '@/features/auth/api'
import { useAccount } from '@/features/auth/queries'
import { DAY_MS } from '@/lib/budapest'

import { useMyFriends, useMyStats } from './api'
import { Dashboard } from './Dashboard'
import { JoinCard } from './JoinCard'
import { OWN_WORDING } from './wording'

/** How long a new player sees how to join the server. */
const JOIN_HINT_DAYS = 7
/** How long a player is welcomed, not welcomed back. */
const WELCOME_DAYS = 1

/**
 * The overview a player lands on after logging in: their own dashboard
 * (Dashboard), with how to join for new players under the hero. The numbers
 * come from GET /api/me/stats, the friends from GET /api/me/friends. A
 * player on their first day is welcomed, not welcomed back.
 */
export function HomePage() {
  const { data: account } = useAccount()
  const stats = useMyStats()
  const friends = useMyFriends()
  // The server's moment once the stats answered (their Date header); the visitor's clock only until then.
  const now = stats.data?.answeredAt
  const greeting = registeredWithin(account, WELCOME_DAYS, now) ? 'Üdv a birodalomban,' : 'Üdv újra a birodalomban,'

  return (
    <>
      <title>{`Főoldal | ${site.name}`}</title>
      <Dashboard
        wording={{ ...OWN_WORDING, greeting }}
        name={account?.display_name}
        registeredAt={account?.registered_at}
        stats={stats}
        friends={friends}
        friendBack={{ to: PAGES.home, label: 'Vissza a főoldalra' }}
      >
        {registeredWithin(account, JOIN_HINT_DAYS, now) && <JoinCard />}
      </Dashboard>
    </>
  )
}

/**
 * Whether the account was created within the last `days` days before `now`: a new player still finding their way.
 * `now` is the server's moment (the stats' answeredAt), so a device clock days off does not show the join hint to an old
 * player or hide it from a new one; the visitor's clock only while it is not known yet.
 */
function registeredWithin(account: Account | null | undefined, days: number, now: number | undefined) {
  if (!account?.registered_at) return false
  return (now ?? Date.now()) - Date.parse(account.registered_at) < days * DAY_MS
}
