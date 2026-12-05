import { faArrowUpRightFromSquare, faLock } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link, useParams } from 'react-router'

import { NoData } from '@/components/app/NoData'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { profilePath } from '@/features/players/links'
import { ApiError } from '@/lib/api'
import { budapestDayAndTime, dateOrDash } from '@/lib/budapest'
import { blurAfterPointerClick } from '@/lib/focus'
import { useLastError } from '@/lib/lastError'
import { cn } from '@/lib/utils'

import { secondaryButtonClass, tileGridClass } from './look'
import { PlayerAccountCard } from './PlayerAccountCard'
import { PlayerHistoryCard } from './PlayerHistoryCard'
import { RunesTile, ShopRankTile } from './PlayerRankCard'
import { PunishmentsCard, PunishmentsTile } from './PlayerSideCards'
import { useManagementPlayer, type ManagementPlayer } from './playersApi'
import { SameIpTile } from './SameIpDialog'
import { BackLink, Card, DocTitle, Dot, LoadError, PageHeader, RankMark, Tag } from './ui'

const FAILED = 'Nem sikerült betölteni a játékost.'

/** The page's parts, 16 px apart on phones and 20 px from md (the canvas). */
const stackClass = 'flex flex-col gap-4 md:gap-5'

/** The four tiles: two by two, four in a row once they fit (xl: the frame's menu takes 256 px beside them). */
const tilesClass = cn(tileGridClass, 'gap-4 md:gap-5 xl:grid-cols-4')

/** Fiók and Előzmények: one column, side by side from lg (equal height, as drawn). */
const columnsClass = 'grid items-start gap-4 md:gap-5 lg:grid-cols-2'

/**
 * /management/jatekosok/:name (artboards Adatlap, AdatlapAktiv, MobilAdatlap; it replaced the staff dialog, owner
 * 2026-12-01). Keyed by the route's name, so another player's page (a same-IP link, Back) starts afresh: its own
 * forms, its own Előzmények, a closed popup.
 */
export function ManagementPlayerPage() {
  const { name = '' } = useParams()
  return <PlayerPage key={name} name={name} />
}

function PlayerPage({ name }: { name: string }) {
  const player = useManagementPlayer(name)
  // A failure kept while the query is asked again (focus, reconnect): "Nincs ilyen játékos." must not turn generic.
  const error = useLastError(player)

  if (player.data) return <Loaded player={player.data} />
  if (player.isFetched) {
    return <LoadFailed name={name} error={error} onRetry={() => void player.refetch()} retrying={player.isFetching} />
  }
  return <Loading name={name} />
}

/**
 * Top to bottom: the header card, the four tiles, Fiók beside Előzmények, then Büntetések across the full width only
 * when the player has any (none or unreadable: the tile says so). Above it "← Játékosok" (owner 2026-12-04, the
 * "vékony fejléc"); the name in the header card stays the h1. Fiók and Előzmények keep their own heights (items-start):
 * stretched to a long history, Fiók ended in an empty block.
 */
function Loaded({ player }: { player: ManagementPlayer }) {
  return (
    <>
      {/* The name is the visible h1 here (the header card), so only the <title> and the way back. */}
      <DocTitle title={player.name} />
      <div className={stackClass}>
        <BackToPlayers />
        <PlayerHeader player={player} />
        <div className={tilesClass}>
          <ShopRankTile player={player} />
          <RunesTile player={player} />
          <PunishmentsTile punishments={player.punishments} />
          <SameIpTile accounts={player.same_ip_accounts} />
        </div>
        <div className={columnsClass}>
          <PlayerAccountCard player={player} />
          <PlayerHistoryCard name={player.name} now={new Date(player.answeredAt)} />
        </div>
        {player.punishments && player.punishments.length > 0 && <PunishmentsCard punishments={player.punishments} />}
      </div>
    </>
  )
}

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
      <RankMark rank={player.rank} className="h-5.75 min-w-0 object-left" />
    </span>
  )
}

/**
 * The header card: the 64 px head, the name (the serif), the tags (the rank, "Online" with the green dot / "Offline"
 * with a muted one, "Zárolva") and "Nyilvános profil" (the public profile, the same tab). A locked account gets the
 * red banner inside the card: the reason ("Zárolva" without one), then who locked it and when. No lock button: locks
 * are set in game.
 */
function PlayerHeader({ player }: { player: ManagementPlayer }) {
  const lock = player.lock
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4 p-5">
        <PlayerHead name={player.name} className="size-16 shrink-0 rounded-[10px]" />
        <div className="flex min-w-0 flex-[1_1_11.25rem] flex-col gap-2.5">
          <h1 className="font-heading text-[32px] leading-[1.05] wrap-anywhere text-foreground">{player.name}</h1>
          <div className="flex flex-wrap gap-2">
            <PlayerRankTag player={player} />
            {player.online ? (
              <Tag tone="ok">
                <Dot tone="ok" />
                Online
              </Tag>
            ) : (
              <Tag tone="neutral">
                <Dot tone="off" />
                Offline
              </Tag>
            )}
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
                {`Zárolta: ${lock.locked_by} · ${dateOrDash(lock.locked_at, budapestDayAndTime)}`}
              </span>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}

/** "← Játékosok", on its own line above the page. */
function BackToPlayers() {
  return (
    <div className="-my-1.5 flex">
      <BackLink to={MANAGEMENT_PAGES.players} label="Játékosok" />
    </div>
  )
}

/** players.not_found (or any 404) -> "Nincs ilyen játékos." with the way back; anything else the failure's own text. */
function LoadFailed({ name, error, onRetry, retrying }: { name: string; error: unknown; onRetry: () => void; retrying: boolean }) {
  if (error instanceof ApiError && error.status === 404) {
    return (
      <>
        <PageHeader title={name} back={{ to: MANAGEMENT_PAGES.players, label: 'Játékosok' }} />
        <Card className="flex flex-col items-center gap-4 p-8 text-center">
          <p className="text-muted-foreground">Nincs ilyen játékos.</p>
          <Link to={MANAGEMENT_PAGES.players} onClick={blurAfterPointerClick} className={secondaryButtonClass}>
            Vissza a játékosokhoz
          </Link>
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHeader title={name} back={{ to: MANAGEMENT_PAGES.players, label: 'Játékosok' }} />
      <Card>
        <LoadError message={FAILED} onRetry={onRetry} retrying={retrying} />
      </Card>
    </>
  )
}

/** A card's outline while the player loads: the title bar and a few rows. */
function SkeletonCard({ rows }: { rows: number }) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <Skeleton className="h-5 w-28" />
      {Array.from({ length: rows }, (_, row) => (
        <Skeleton key={row} className="h-5 w-full" />
      ))}
    </Card>
  )
}

/** The loaded page's outline: the header, the four tiles, the two cards. */
function Loading({ name }: { name: string }) {
  return (
    <>
      <DocTitle title={name} />
      <div aria-busy="true" className={stackClass}>
        <span className="sr-only">Betöltés…</span>
        <BackToPlayers />
        <Card className="flex items-center gap-5 p-5">
          <Skeleton className="size-16 shrink-0 rounded-[10px]" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-6 w-36" />
          </div>
        </Card>
        <div className={tilesClass}>
          {[0, 1, 2, 3].map((tile) => (
            <Card key={tile} className="flex flex-col gap-2.5 px-5 py-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-16" />
            </Card>
          ))}
        </div>
        <div className={columnsClass}>
          <SkeletonCard rows={5} />
          <SkeletonCard rows={2} />
        </div>
      </div>
    </>
  )
}
