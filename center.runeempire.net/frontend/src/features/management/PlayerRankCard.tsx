import { faCoins } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { NoData } from '@/components/app/NoData'
import { budapestUntil, countFormat, dateOrDash } from '@/lib/budapest'

import type { ManagementPlayer } from './playersApi'
import { RankImage, StatTile } from './ui'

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

/** "Rúna": the rune coin and the balance; null (RunePoints unreadable) is the dash. */
export function RunesTile({ runes }: { runes: number | null }) {
  return (
    <StatTile size="sm" label="Rúna">
      {runes === null ? (
        <NoData />
      ) : (
        <span className="inline-flex items-center gap-2 tabular-nums">
          <FontAwesomeIcon icon={faCoins} aria-hidden="true" className="size-4 text-primary" />
          {countFormat.format(runes)}
        </span>
      )}
    </StatTile>
  )
}
