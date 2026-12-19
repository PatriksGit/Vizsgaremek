import { faUserSlash } from '@fortawesome/free-solid-svg-icons'
import { Link } from 'react-router'

import { EmptyState } from '@/components/app/EmptyState'
import { playerCardHover, playerGridColumns, playerHeadGrow } from '@/components/app/interactive'
import { LoadError } from '@/components/app/LoadError'
import { panelLook } from '@/components/app/Panel'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { PAGES } from '@/features/app/nav'
import { useLastError } from '@/hooks/useLastError'
import { formMessage } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { enterAfter, staggerDelay } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { MORE_SHOWN_UP_TO, morePlayersText, resultsFor, searchable, SEARCH_MIN_LENGTH, type usePlayerSearch } from './api'
import { profilePath } from './links'

const cardClass = cn(panelLook, 'flex min-h-16.5 items-center gap-3 px-4 py-3')

/** The friends list's columns (playerGridColumns), so a result card is as wide as a friend card. */
const gridClass = cn(playerGridColumns, 'gap-3')

/** The hint and the skeletons arrive after the search box. */
const BELOW_DELAY = 300

type PlayerResultsProps = {
  /** What the box holds now. */
  query: string
  /** The search for the address's query; its data may still be the previous query's answer. */
  search: ReturnType<typeof usePlayerSearch>
}

/**
 * What stands under the search box: the hint, "no hit", the error with a retry, skeletons, or the players found.
 */
export function PlayerResults({ query, search }: PlayerResultsProps) {
  const lastError = useLastError(search)
  if (query.length < SEARCH_MIN_LENGTH) {
    return (
      <p className="content-in text-center text-sm text-muted-foreground" style={enterAfter(BELOW_DELAY)}>
        Írj be legalább {SEARCH_MIN_LENGTH} betűt a névből.
      </p>
    )
  }

  const shown = resultsFor(search.data, query)

  // A character no name has can match nobody: no need to ask. Otherwise "none" only from this query's own answer.
  if (!searchable(query) || (shown?.exact && shown.players.length === 0)) {
    return (
      <div role="status" className="content-in">
        <EmptyState icon={faUserSlash} title="Erre a névre nincs találat" text="Nézd meg, jól írtad-e, vagy próbáld kevesebb betűvel." />
      </div>
    )
  }

  // A failed background refresh keeps its answer on screen (like the overview's cards), also while typing on from it.
  // Asked again, a failed search is pending or shows the previous answer (TanStack): still failed, so the button keeps the focus.
  // An earlier query's answer (placeholder data) does not stand in for it meanwhile: the pressed button would vanish.
  const failed = search.isFetched && (search.error !== null || search.isPending || search.isPlaceholderData)
  if (failed && (!shown || search.isPlaceholderData)) {
    return (
      <div className="content-in">
        <LoadError message={formMessage(lastError, 'A keresés most nem sikerült, próbáld újra.')} query={search} />
      </div>
    )
  }

  // Nothing to show until this query's answer comes: the first search, or an earlier answer that does not fit.
  if (!shown || shown.players.length === 0) {
    return (
      <div aria-busy="true" className="content-in" style={enterAfter(BELOW_DELAY)}>
        <SearchingCards />
      </div>
    )
  }

  return <ResultCards shown={shown} query={query} />
}

function SearchingCards() {
  return (
    <>
      <span className="sr-only">Keresés…</span>
      <ul aria-hidden="true" className={gridClass}>
        {[28, 20, 32, 24, 18, 26].map((width, index) => (
          <li key={index} className={cardClass}>
            <Skeleton className="size-10 rounded-md" />
            <Skeleton className="h-4" style={{ width: width * 4 }} />
          </li>
        ))}
      </ul>
    </>
  )
}

/** The cards arrive one after another from the moment they replace the skeletons, the stagger capped after six like the rank shop. */
const CARD_STEP = 50

/**
 * A card per player, each a link to their profile, then one that says how many others match. A card that stays while the
 * player types on keeps its place without arriving again (keyed by name).
 */
function ResultCards({ shown, query }: { shown: NonNullable<ReturnType<typeof resultsFor>>; query: string }) {
  // One or two cards would stand at the left edge, away from the centred box: they take the box's own column instead.
  const few = shown.players.length + shown.more <= 2

  return (
    <>
      {shown.exact && (
        <p role="status" className="sr-only">
          {/* Above the cap the backend stopped counting: say so, like the "999+" card. */}
          {shown.more > MORE_SHOWN_UP_TO && 'Legalább '}
          {countFormat.format(shown.players.length + shown.more)} találat
        </p>
      )}
      <ul aria-label="Találatok" className={cn(gridClass, few && 'mx-auto w-full max-w-xl', 'transition-opacity', !shown.exact && 'opacity-70')}>
        {shown.players.map((player, index) => (
          <li key={player.name} className="content-in" style={enterAfter(staggerDelay(index, CARD_STEP))}>
            <Link
              to={profilePath(player.name)}
              state={{ back: { to: `${PAGES.players}?q=${encodeURIComponent(query)}`, label: 'Vissza a kereséshez' } }}
              className={cn(cardClass, playerCardHover)}
            >
              <PlayerHead name={player.name} className={cn('size-10 shrink-0 rounded-md', playerHeadGrow)} />
              <span className="min-w-0 truncate font-bold text-foreground">{player.name}</span>
            </Link>
          </li>
        ))}
        {shown.more > 0 && (
          <li
            className={cn(cardClass, 'content-in justify-center border-dashed text-center text-sm text-muted-foreground')}
            style={enterAfter(staggerDelay(shown.players.length, CARD_STEP))}
          >
            {morePlayersText(shown.more)}
          </li>
        )}
      </ul>
    </>
  )
}
