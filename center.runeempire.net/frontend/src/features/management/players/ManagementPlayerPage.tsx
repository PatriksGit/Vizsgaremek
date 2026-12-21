import { useParams } from 'react-router'

import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES } from '@/config/nav'
import { Card, CardRow, LoadError, NotFoundCard } from '@/features/management/shared/cards'
import { statTilesClass } from '@/features/management/shared/look'
import { BackLink, DocTitle, PageHeader } from '@/features/management/shared/PageHeader'
import { useLastError } from '@/hooks/useLastError'
import { hasStatus } from '@/lib/api'

import { PlayerAccountCard } from './PlayerAccountCard'
import { PlayerHeaderCard } from './PlayerHeaderCard'
import { PlayerHistoryCard } from './PlayerHistoryCard'
import { PunishmentsCard, PunishmentsTile } from './PlayerPunishments'
import { useManagementPlayer, type ManagementPlayer } from './playersApi'
import { RunesTile, ShopRankTile } from './PlayerTiles'
import { SameIpTile } from './SameIpTile'

const FAILED = 'Nem sikerült betölteni a játékost.'

/** The page's parts, 16 px apart on phones and 20 px from md (the canvas). */
const stackClass = 'flex flex-col gap-4 md:gap-5'

/** Fiók and Előzmények: one column, side by side from lg, each at its own height. */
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
    return <LoadFailed name={name} error={error} query={player} />
  }
  return <Loading name={name} />
}

/**
 * Top to bottom: the header card, the four tiles, Büntetések across the full width only when the player has any (none or
 * unreadable: the tile says so), then Fiók beside Előzmények (owner, 2026-12-18: an active punishment is seen at once). Above it "← Játékosok" (owner 2026-12-04, the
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
        <PlayerHeaderCard player={player} />
        <div className={statTilesClass}>
          <ShopRankTile player={player} />
          <RunesTile player={player} />
          <PunishmentsTile punishments={player.punishments} />
          <SameIpTile accounts={player.same_ip_accounts} />
        </div>
        {player.punishments && player.punishments.length > 0 && <PunishmentsCard punishments={player.punishments} />}
        <div className={columnsClass}>
          <PlayerAccountCard player={player} />
          <PlayerHistoryCard name={player.name} now={new Date(player.answeredAt)} />
        </div>
      </div>
    </>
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

/** players.not_found (or any 404) -> "Nincs ilyen játékos." with the way back; anything else the page's own sentence. */
function LoadFailed({ name, error, query }: { name: string; error: unknown; query: ReturnType<typeof useManagementPlayer> }) {
  return (
    <>
      <PageHeader title={name} back={{ to: MANAGEMENT_PAGES.players, label: 'Játékosok' }} />
      {hasStatus(error, 404) ? (
        <NotFoundCard text="Nincs ilyen játékos." to={MANAGEMENT_PAGES.players} label="Vissza a játékosokhoz" />
      ) : (
        <Card>
          <LoadError message={FAILED} query={query} />
        </Card>
      )}
    </>
  )
}

/** A card's outline while the player loads: the title bar and a few rows, as tall as Fiók's (two lines each on a phone). */
function SkeletonCard({ rows }: { rows: number }) {
  return (
    <Card>
      <div className="flex min-h-14 items-center px-5">
        <Skeleton className="h-5 w-28" />
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <CardRow key={row} className="min-h-14 py-2 max-md:min-h-19.5">
          <Skeleton className="h-5 w-full" />
        </CardRow>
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
        {/* Wraps as PlayerHeaderCard does, so on a phone "Nyilvános profil" has its line here too. */}
        <Card className="flex flex-wrap items-center gap-x-5 gap-y-4 p-5">
          <Skeleton className="size-16 shrink-0 rounded-[10px]" />
          <div className="flex min-w-0 flex-[1_1_11.25rem] flex-col gap-3">
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-6 w-36" />
          </div>
          <Skeleton className="h-11 w-40 rounded-[10px]" />
        </Card>
        <div className={statTilesClass}>
          {[0, 1, 2, 3].map((tile) => (
            <Card key={tile} className="flex min-h-20.75 flex-col gap-2.5 px-5 py-4 max-md:min-h-23.75">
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
