import { faUsers } from '@fortawesome/free-solid-svg-icons'

import { EmptyState } from '@/components/app/EmptyState'
import { Button } from '@/components/ui/button'
import { Card, CardFooter, LoadError, NoMatch } from '@/features/management/shared/cards'
import { loadFailed } from '@/features/management/shared/loadFailed'
import { smallButtonClass } from '@/features/management/shared/look'
import { useCompactList } from '@/features/management/shared/useCompactList'
import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { useManagementPlayers } from './playersApi'
import { PlayersCompactList } from './PlayersCompactList'
import { PlayersTable } from './PlayersTable'

const FAILED = 'Nem sikerült betölteni a játékosokat.'

type Answer = NonNullable<ReturnType<typeof useManagementPlayers>['data']>

type ListProps = {
  players: ReturnType<typeof useManagementPlayers>
  /** The page the address asks for: Előző and Következő count from it, not from a kept answer. */
  page: number
  onPage: (page: number) => void
  /** A search or a filter is set: an empty answer is "nothing fits", not "nobody yet". */
  filtered: boolean
  onClear: () => void
}

/**
 * The players in one card: a table from lg, a card list below it (one tree, chosen by useCompactList), then the footer.
 * A failed load, no match and no player at all each say so in its place.
 */
export function PlayersList({ players, page, onPage, filtered, onClear }: ListProps) {
  const compact = useCompactList()
  const data = players.data

  if (loadFailed(players)) {
    return (
      <Card>
        <LoadError message={FAILED} query={players} />
      </Card>
    )
  }

  // The previous filter's or page's answer, kept (dimmed) while the new one loads.
  const stale = players.isPlaceholderData
  const rows = data?.rows ?? []
  // The previous filter's empty answer says nothing about this one.
  const loading = !data || (rows.length === 0 && (stale || data.total > 0))
  const Rows = compact ? PlayersCompactList : PlayersTable

  return (
    <Card aria-busy={!data || stale}>
      {!data && <p className="sr-only">Betöltés…</p>}
      {loading || rows.length > 0 ? (
        <Rows rows={rows} loading={loading} stale={stale} />
      ) : filtered ? (
        <NoMatch text="Erre a keresésre és szűrésre egy játékos sem illik." onClear={onClear} />
      ) : (
        <EmptyState icon={faUsers} title="Még nincs játékos" text="Az első regisztráció után itt jelenik meg." />
      )}
      {rows.length > 0 && !loading && data && <Footer data={data} page={page} onPage={onPage} />}
    </Card>
  )
}

/** The count and, only past one page, the range shown and the page buttons. */
function Footer({ data, page, onPage }: { data: Answer; page: number; onPage: (page: number) => void }) {
  const paged = data.total > data.perPage
  const lastPage = Math.max(1, Math.ceil(data.total / data.perPage))
  const first = (data.page - 1) * data.perPage + 1
  const range = `${countFormat.format(first)}–${countFormat.format(first + data.rows.length - 1)}`

  return (
    <CardFooter>
      <span className={cn(paged && 'max-md:hidden')}>{`${countFormat.format(data.total)} játékos`}</span>
      {paged && (
        <div className="ml-auto flex items-center gap-3 max-md:w-full">
          {/* On a phone the range stands in the count's place: it says the page and the total at once. */}
          <span className="tabular-nums max-md:mr-auto">{`${range} / ${countFormat.format(data.total)}`}</span>
          <PageButton label="Előző" disabled={page <= 1} onClick={() => onPage(page - 1)} />
          <PageButton label="Következő" disabled={page >= lastPage} onClick={() => onPage(page + 1)} />
        </div>
      )}
    </CardFooter>
  )
}

/** Focusable at the end too: a button that turns disabled under the keyboard drops the focus onto the page. */
function PageButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <Button
      variant="outline"
      disabled={disabled}
      focusableWhenDisabled
      onClick={onClick}
      className={smallButtonClass}
    >
      {label}
    </Button>
  )
}
