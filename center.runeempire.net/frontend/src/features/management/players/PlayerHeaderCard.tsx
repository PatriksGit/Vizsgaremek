import { faArrowUpRightFromSquare, faLock } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link } from 'react-router'

import { NoData } from '@/components/app/NoData'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Card } from '@/features/management/shared/cards'
import { secondaryButtonClass } from '@/features/management/shared/look'
import { RankMark } from '@/features/management/shared/RankMark'
import { Dot, Tag } from '@/features/management/shared/Tag'
import { profilePath } from '@/features/players/links'
import { dayAndTime } from '@/lib/budapest'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import type { ManagementPlayer } from './playersApi'

/** The player's rank as a tag: the default group the neutral "Játékos", unreadable the dash (missing, never left out). */
function PlayerRankTag({ player }: { player: ManagementPlayer }) {
  if (!player.rank) {
    return player.unavailable.includes('rank') ? (
      <Tag tone="neutral">
        <NoData />
      </Tag>
    ) : null
  }
  if (player.rank.group === 'default') return <Tag tone="neutral">{player.rank.name}</Tag>
  return (
    <span className="flex max-w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <span className="text-[13px] text-muted-foreground">Csoport</span>
      <RankMark
        rank={player.rank}
        className="h-5.75 min-w-0 object-left"
        // A long group name wraps in the card, which cut it.
        tagClassName="max-w-full whitespace-normal wrap-anywhere"
      />
    </span>
  )
}

/**
 * The header card: the 64 px head, the name (the serif), the tags (the rank, "Online" with the green dot / "Offline"
 * with a muted one, "Zárolva") and "Nyilvános profil" (the public profile, the same tab). A locked account gets the
 * red banner inside the card: the reason ("Zárolva" without one), then who locked it and when. No lock button: locks
 * are set in game.
 */
export function PlayerHeaderCard({ player }: { player: ManagementPlayer }) {
  const lock = player.lock
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4 p-5">
        <PlayerHead name={player.name} className="size-16 shrink-0 rounded-[10px]" />
        <div className="flex min-w-0 flex-[1_1_11.25rem] flex-col gap-2.5">
          <h1 className="font-heading text-[32px] leading-[1.05] wrap-anywhere text-foreground">{player.name}</h1>
          <div className="flex flex-wrap gap-2">
            <PlayerRankTag player={player} />
            <Tag tone={player.online ? 'ok' : 'neutral'}>
              <Dot tone={player.online ? 'ok' : 'off'} />
              {player.online ? 'Online' : 'Offline'}
            </Tag>
            {player.locked && <Tag tone="danger">Zárolva</Tag>}
          </div>
        </div>
        {/* Wraps onto two lines rather than sticking out of the card at a large text size. */}
        <Link
          to={profilePath(player.name)}
          onClick={blurAfterPointerClick}
          className={cn(secondaryButtonClass, 'h-auto min-h-11 max-w-full py-2 text-center whitespace-normal')}
        >
          <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
          Nyilvános profil
        </Link>
      </div>
      {player.locked && (
        <div className="flex items-start gap-3.5 border-t border-danger/30 bg-danger/10 px-5 py-3.5">
          <FontAwesomeIcon icon={faLock} aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-danger" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.75">
            <span className="font-bold wrap-anywhere text-foreground">{lock?.reason || 'Zárolva'}</span>
            {lock && (
              <span className="text-[13px] wrap-anywhere text-soft">
                {`Zárolta: ${lock.locked_by} · ${dayAndTime(lock.locked_at)}`}
              </span>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
