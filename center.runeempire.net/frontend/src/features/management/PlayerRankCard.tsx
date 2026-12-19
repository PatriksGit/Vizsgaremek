import { faCoins, faPen } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'

import { FitLine } from '@/components/app/FitLine'
import { NoData } from '@/components/app/NoData'
import { budapestUntil, countFormat, dateOrDash } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { ManagementPlayer } from './playersApi'
import { RankImage } from './RankMark'
import { RuneChangeDialog } from './RuneChangeDialog'
import { IconButton, StatTile } from './ui'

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
        size="sm"
        label="Vásárolt rang"
        aside={rank.expires_at ? dateOrDash(rank.expires_at, (date) => budapestUntil(date, now)) : 'Végleges'}
      >
        <RankImage group={rank.group} />
      </StatTile>
    )
  }
  return (
    <StatTile size="sm" label="Vásárolt rang">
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
  // A changed balance lights up like the player's own (BalanceBar); the first one shown does not.
  const [last, setLast] = useState({ runes, changed: false })
  if (last.runes !== runes) setLast({ runes, changed: last.runes !== null && runes !== null })
  return (
    <>
      <StatTile
        size="sm"
        label="Rúna"
        action={
          runes !== null && (
            // -my-1 as the same-IP tile's: the 32 px button does not make the tile taller than its neighbours.
            <IconButton
              icon={faPen}
              size="sm"
              label="Rúna módosítása"
              onClick={() => setOpen(true)}
              disabled={player.protected}
              className="-my-1"
            />
          )
        }
      >
        {runes === null ? (
          <NoData />
        ) : (
          // One line that shrinks to the tile (FitLine): "9 950 100" beside the 44 px phone button was cut to "9 950 10".
          <FitLine key={runes} lineClassName={cn('inline-flex items-center gap-2 tabular-nums', last.changed && 'balance-changed')}>
            <FontAwesomeIcon icon={faCoins} aria-hidden="true" className="size-4 text-primary" />
            {countFormat.format(runes)}
          </FitLine>
        )}
      </StatTile>
      {/* Mounted without a balance too: a refetch without one (after a lost answer) must not take the open popup and its line away. */}
      <RuneChangeDialog player={player} open={open} onOpenChange={setOpen} />
    </>
  )
}
