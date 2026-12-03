import { Link, useParams } from 'react-router'

import { NoData } from '@/components/app/NoData'
import { PlayerHead } from '@/components/app/PlayerHead'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { site } from '@/config/site'
import { MANAGEMENT_NAV, MANAGEMENT_PAGES } from '@/features/app/nav'
import { profilePath } from '@/features/players/links'
import { ApiError, formMessage } from '@/lib/api'
import { blurAfterPointerClick } from '@/lib/focus'
import { useLastError } from '@/lib/lastError'
import { cn } from '@/lib/utils'

import { PlayerAccountCard, rowButtonClass } from './PlayerAccountCard'
import { PlayerHistoryCard } from './PlayerHistoryCard'
import { PlayerRankCard } from './PlayerRankCard'
import { PlayerSideCards } from './PlayerSideCards'
import { useManagementPlayer, type ManagementPlayer } from './playersApi'
import { Card, PageTitle, RankTag, Tag } from './ui'

const FAILED = 'A játékost most nem sikerült betölteni.'

/**
 * /management/jatekosok/:name (artboard Player; it replaced the staff dialog, owner 2026-12-01): the header, then the
 * cards in two columns from lg (left 2/3, right 1/3), one column below. Keyed by the route's name, so another player's
 * page (a same-IP link, Back) starts afresh: its own forms, its own Előzmények.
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
  if (player.isFetched) return <LoadFailed name={name} error={error} />
  return <Loading name={name} />
}

function Loaded({ player }: { player: ManagementPlayer }) {
  return (
    <>
      {/* The name is the visible h1 here, so only the <title> (PageTitle would add a second, sr-only h1). */}
      <title>{`${player.name} | ${MANAGEMENT_NAV.label} | ${site.name}`}</title>
      <div className="flex flex-col gap-4">
        <PlayerHeader player={player} />
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
            <PlayerAccountCard player={player} />
            <PlayerRankCard player={player} />
            <PlayerHistoryCard name={player.name} />
          </div>
          <PlayerSideCards player={player} />
        </div>
      </div>
    </>
  )
}

/**
 * The head (72 px), the name, the tags (the rank, Online / Offline, Zárolva) and the link to the public profile. An
 * unreadable rank is the dash (missing), never left out. No lock button: locks are set in game.
 */
function PlayerHeader({ player }: { player: ManagementPlayer }) {
  return (
    <Card className="flex flex-wrap items-center gap-5 p-6">
      <PlayerHead name={player.name} className="size-18 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-[1_1_17.5rem]">
        <h1 className="font-heading text-4xl leading-tight wrap-anywhere text-foreground">{player.name}</h1>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {player.rank ? (
            <RankTag rank={player.rank} />
          ) : (
            player.unavailable.includes('rank') && (
              <Tag tone="neutral">
                <NoData />
              </Tag>
            )
          )}
          <Tag tone={player.online ? 'ok' : 'neutral'}>{player.online ? 'Online' : 'Offline'}</Tag>
          {player.locked && <Tag className="bg-lock/12 text-lock">Zárolva</Tag>}
        </div>
      </div>
      <Link
        to={profilePath(player.name)}
        onClick={blurAfterPointerClick}
        className={cn(buttonVariants({ variant: 'outline' }), rowButtonClass, 'h-11')}
      >
        Nyilvános profil
      </Link>
    </Card>
  )
}

/** players.not_found (or any 404) -> "Nincs ilyen játékos." with the way back; anything else the failure's own text. */
function LoadFailed({ name, error }: { name: string; error: unknown }) {
  if (error instanceof ApiError && error.status === 404) {
    return (
      <>
        <PageTitle title={name} />
        <Card className="flex flex-col items-center gap-4 p-8 text-center">
          <p className="text-muted-foreground">Nincs ilyen játékos.</p>
          <Link
            to={MANAGEMENT_PAGES.players}
            onClick={blurAfterPointerClick}
            className={cn(buttonVariants({ variant: 'outline' }), rowButtonClass, 'h-11 px-5')}
          >
            Vissza a játékosokhoz
          </Link>
        </Card>
      </>
    )
  }

  return (
    <>
      <PageTitle title={name} />
      <p role="alert" className="text-center text-muted-foreground">
        {formMessage(error, FAILED)}
      </p>
    </>
  )
}

/** A card's outline while the player loads: the title bar and a few rows. */
function SkeletonCard({ rows }: { rows: number }) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <Skeleton className="h-6 w-32" />
      {Array.from({ length: rows }, (_, row) => (
        <Skeleton key={row} className="h-5 w-full" />
      ))}
    </Card>
  )
}

function Loading({ name }: { name: string }) {
  return (
    <>
      <PageTitle title={name} />
      <div aria-busy="true" className="flex flex-col gap-4">
        <span className="sr-only">Betöltés…</span>
        <Card className="flex items-center gap-5 p-6">
          <Skeleton className="size-18 shrink-0 rounded-lg" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-5 w-36" />
          </div>
        </Card>
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
            <SkeletonCard rows={4} />
            <SkeletonCard rows={2} />
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <SkeletonCard rows={1} />
            <SkeletonCard rows={1} />
          </div>
        </div>
      </div>
    </>
  )
}
