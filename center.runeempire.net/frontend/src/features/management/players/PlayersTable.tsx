import { faChevronRight } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link } from 'react-router'

import { NoData } from '@/components/app/NoData'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { managementPlayerPage } from '@/config/nav'
import { rowLinkClass, stretchedLinkClass, tableClass, tdClass, thClass } from '@/features/management/shared/look'
import { None } from '@/features/management/shared/None'
import { RankMark } from '@/features/management/shared/RankMark'
import { ScrollX } from '@/features/management/shared/ScrollX'
import { Dot, Tag } from '@/features/management/shared/Tag'
import { budapestShortDay, dateOrDash, dayAndTime } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { PlayerRow } from './playersApi'

/**
 * The table's columns (written in capitals by CSS, so a screen reader reads words, not letters). Below xl "Regisztrált"
 * hides (the player page shows it) and the e-mail is capped narrower, so long rank names and e-mails still fit the
 * 846 px card at 1024 px.
 */
const COLUMNS = ['Játékos', 'E-mail', 'Rang', '2FA', 'Állapot', 'Utolsó belépés', 'Regisztrált']

/** The players as a table (from lg); `stale` rows are the previous filter's, dimmed, and skeleton rows follow while `loading`. */
export function PlayersTable({ rows, loading, stale }: { rows: PlayerRow[]; loading: boolean; stale: boolean }) {
  return (
    <ScrollX>
      <table className={cn(tableClass, 'min-w-185 transition-opacity xl:min-w-210', stale && 'opacity-70')}>
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <th key={column} scope="col" className={cn(thClass, column === 'Regisztrált' && 'max-xl:hidden')}>
                {column}
              </th>
            ))}
            <th aria-hidden="true" className={cn(thClass, 'w-8')} />
          </tr>
        </thead>
        <tbody>
          {rows.map((player) => (
            <Row key={player.name} player={player} />
          ))}
          {loading && <SkeletonRows />}
        </tbody>
      </table>
    </ScrollX>
  )
}

function Row({ player }: { player: PlayerRow }) {
  return (
    <tr className="group fade-in relative transition-colors hover:bg-raised">
      <td className={tdClass}>
        <Link to={managementPlayerPage(player.name)} className={cn(rowLinkClass, 'group-hover:text-primary', stretchedLinkClass)}>
          <PlayerHead name={player.name} className="size-7 shrink-0 rounded-[5px]" />
          <span className="truncate">{player.name}</span>
        </Link>
      </td>
      <td title={player.email ?? undefined} className={cn(tdClass, 'max-w-48 truncate xl:max-w-60')}>{player.email ?? <None />}</td>
      <td className={tdClass}>
        {!player.rank ? (
          <NoData />
        ) : player.rank.group === 'default' ? (
          <span className="text-muted-foreground">{player.rank.name}</span>
        ) : (
          <RankMark rank={player.rank} />
        )}
      </td>
      <td className={cn(tdClass, player.two_factor_enabled ? 'text-soft' : 'text-muted-foreground')}>
        {player.two_factor_enabled ? 'Be' : 'Ki'}
      </td>
      <td className={tdClass}>
        {/* In game or not (accounts.active); a lock is the louder fact, so its tag stands beside it. */}
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className={cn('inline-flex items-center gap-2', player.online ? 'text-soft' : 'text-muted-foreground')}>
            <Dot tone={player.online ? 'ok' : 'off'} />
            {player.online ? 'Online' : 'Offline'}
          </span>
          {player.locked && <Tag tone="danger">Zárolva</Tag>}
        </span>
      </td>
      <td className={cn(tdClass, 'whitespace-nowrap tabular-nums')}>
        {player.last_login_at ? (
          dayAndTime(player.last_login_at)
        ) : (
          <span className="text-muted-foreground">Még nem lépett be</span>
        )}
      </td>
      <td className={cn(tdClass, 'whitespace-nowrap tabular-nums max-xl:hidden')}>
        {player.registered_at ? dateOrDash(player.registered_at, budapestShortDay) : <None />}
      </td>
      <td aria-hidden="true" className={cn(tdClass, 'text-muted-foreground')}>
        <FontAwesomeIcon icon={faChevronRight} className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground" />
      </td>
    </tr>
  )
}

function SkeletonRows() {
  return [0, 1, 2, 3, 4].map((row) => (
    <tr key={row} aria-hidden="true">
      <td className={tdClass}>
        <div className="flex items-center gap-3">
          <Skeleton className="size-7 shrink-0 rounded-[5px]" />
          <Skeleton className="h-4 w-24" />
        </div>
      </td>
      {COLUMNS.slice(1).map((column) => (
        <td key={column} className={cn(tdClass, column === 'Regisztrált' && 'max-xl:hidden')}>
          <Skeleton className="h-4 w-16" />
        </td>
      ))}
      <td className={tdClass} />
    </tr>
  ))
}
