import { faCoins, faPen } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'

import { FitLine } from '@/components/app/FitLine'
import { NoData } from '@/components/app/NoData'
import { StatTile } from '@/features/management/shared/cards'
import { IconButton } from '@/features/management/shared/controls'
import { RankImage } from '@/features/management/shared/RankMark'
import { useChanged } from '@/hooks/useChanged'
import { budapestUntil, countFormat, dateOrDash } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { ManagementPlayer } from './playersApi'
import { RuneChangeDialog } from './RuneChangeDialog'

/**
 * "Vásárolt rang" (the tiles of artboards Adatlap, AdatlapAktiv, MobilAdatlap): the shop rank's in-game prefix image
 * and until when ("dec. 28-ig", on the server's year: `now` is the player answer's moment) or "Végleges"; none ->
 * "Nincs aktív"; LuckPerms unreadable -> the dash (missing, not none).
 */
export function ShopRankTile({ player }: { player: ManagementPlayer }) {
  const rank = player.shop_rank
  const now = new Date(player.answeredAt)
  if (rank) {
    return (
      <StatTile
        label="Vásárolt rang"
        aside={rank.expires_at ? dateOrDash(rank.expires_at, (date) => budapestUntil(date, now)) : 'Végleges'}
      >
        <RankImage group={rank.group} />
      </StatTile>
    )
  }
  return (
    <StatTile label="Vásárolt rang">
      {player.unavailable.includes('rank') ? <NoData /> : <span className="text-soft">Nincs aktív</span>}
    </StatTile>
  )
}

/**
 * "Rúna": the rune coin and the balance, with the pen that opens the change popup; null (RunePoints unreadable) is the
 * dash and no pen (a change needs a balance to check against). On a manager's account the pen is disabled, with no
 * text (the backend refuses it too).
 */
export function RunesTile({ player }: { player: ManagementPlayer }) {
  const [open, setOpen] = useState(false)
  const runes = player.runes
  return (
    <>
      <StatTile
        label="Rúna"
        action={
          runes !== null && (
            <IconButton
              icon={faPen}
              size="sm"
              label="Rúna módosítása"
              onClick={() => setOpen(true)}
              disabled={player.protected}
            />
          )
        }
      >
        {runes === null ? <NoData /> : <Balance runes={runes} />}
      </StatTile>
      {/* Mounted without a balance too: a refetch without one (after a lost answer) must not take the open popup and its line away. */}
      <RuneChangeDialog player={player} open={open} onOpenChange={setOpen} />
    </>
  )
}

/** The tile's number: a change lights it up, like the player's own balance (BalanceBar). */
function Balance({ runes }: { runes: number }) {
  const changed = useChanged(runes)
  return (
    // One line that shrinks to the tile (FitLine): "9 950 100" beside the 44 px phone button was cut to "9 950 10".
    <FitLine key={runes} lineClassName={cn('inline-flex items-center gap-2 tabular-nums', changed && 'balance-changed')}>
      <FontAwesomeIcon icon={faCoins} aria-hidden="true" className="size-4 text-primary" />
      {countFormat.format(runes)}
    </FitLine>
  )
}
