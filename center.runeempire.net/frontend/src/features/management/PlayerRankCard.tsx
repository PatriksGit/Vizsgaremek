import { NoData } from '@/components/app/NoData'
import { rankColor } from '@/components/app/rankColor'
import { countFormat, shortDate } from '@/lib/budapest'

import { playerRowClass, RowLabel } from './PlayerAccountCard'
import type { ManagementPlayer } from './playersApi'
import { Card, CardRow } from './ui'

/** The shop rank the player holds, with its end; none -> "Nincs aktív"; LuckPerms unreadable -> the dash (missing, not none). */
function ShopRank({ player }: { player: ManagementPlayer }) {
  const rank = player.shop_rank
  if (rank) {
    return (
      <>
        <span style={rankColor(rank.color)}>{rank.name}</span>{' '}
        <span className="font-normal text-muted-foreground">
          · {rank.expires_at ? `Lejár: ${shortDate(rank.expires_at)}` : 'Végleges'}
        </span>
      </>
    )
  }
  return player.unavailable.includes('rank') ? <NoData /> : 'Nincs aktív'
}

/**
 * Rang és rúna (artboard Player): the bought rank and the rune balance. Read only in this phase: the rank give / take
 * and the rune change come later (Task 18).
 */
export function PlayerRankCard({ player }: { player: ManagementPlayer }) {
  return (
    <Card title="Rang és rúna">
      <CardRow className={playerRowClass}>
        <RowLabel>Vásárolt rang</RowLabel>
        <span className="min-w-0 flex-[1_1_9rem] font-semibold wrap-anywhere text-foreground">
          <ShopRank player={player} />
        </span>
      </CardRow>
      <CardRow className={playerRowClass}>
        <RowLabel>Rúna</RowLabel>
        <span className="min-w-0 flex-[1_1_9rem] font-semibold text-foreground">
          {player.runes === null ? <NoData /> : countFormat.format(player.runes)}
        </span>
      </CardRow>
    </Card>
  )
}
