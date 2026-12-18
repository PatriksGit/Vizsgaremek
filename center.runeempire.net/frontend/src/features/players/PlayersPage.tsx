import { faMagnifyingGlass, faUserSlash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router'

import { EmptyState } from '@/components/app/EmptyState'
import { playerCardHover, playerGridColumns, playerHeadGrow, textBoxLook } from '@/components/app/interactive'
import { PageTitle } from '@/components/app/PageTitle'
import { panelLook } from '@/components/app/Panel'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { site } from '@/config/site'
import { formMessage } from '@/lib/api'
import { useAddressText } from '@/lib/addressText'
import { countFormat } from '@/lib/budapest'
import { useLastError } from '@/lib/lastError'
import { enterAfter, staggerDelay } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { resultsFor, searchable, SEARCH_MIN_LENGTH, usePlayerSearch } from './api'
import { profilePath } from './links'

/** Above this, the "more" card says "999+": the backend stops counting at 1000. */
const MORE_SHOWN_UP_TO = 999

const cardClass = cn(panelLook, 'flex min-h-16 items-center gap-3 px-4 py-3')

/** The friends list's columns (playerGridColumns), so a result card is as wide as a friend card. */
const gridClass = cn(playerGridColumns, 'gap-3')

/**
 * Page-load order like the other pages: the title, then the search box, then
 * what is under it. The results arrive one after another from the moment
 * they replace the skeletons, the stagger capped after six like the rank
 * shop; a card that stays while the player types on keeps its place without
 * arriving again (keyed by name).
 */
const SEARCH_DELAY = 200
const BELOW_DELAY = 300
const CARD_STEP = 50

/**
 * The Játékosok page: a search box at the top centre; typing lists the
 * players whose name starts with it, narrowing as the player types, each a
 * card that opens their profile. At most 30 cards, then one more that says
 * how many others match, so the page can never list every player. The
 * query lives in the address (?q=), so coming back from a profile shows the
 * same results.
 */
export function PlayersPage() {
  const [params, setParams] = useSearchParams()
  const asked = params.get('q') ?? ''
  // The box follows an address change it did not write itself (the menu's Játékosok link on this page, Back: ranks-players
  // K1); the query is written to the address once typing pauses, and the search follows the address.
  const writeText = useCallback((q: string) => setParams(q ? { q } : {}, { replace: true }), [setParams])
  const { text, setText, query } = useAddressText(asked, writeText)

  const search = usePlayerSearch(asked)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 md:gap-6 lg:mt-6">
      <title>{`Játékosok | ${site.name}`}</title>
      <PageTitle>Játékosok</PageTitle>

      <div className="content-in relative mx-auto w-full max-w-xl" style={enterAfter(SEARCH_DELAY)}>
        <FontAwesomeIcon
          icon={faMagnifyingGlass}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Írj be egy játékosnevet"
          aria-label="Játékosnév"
          maxLength={16}
          autoComplete="off"
          spellCheck={false}
          // Only an empty search: back from a profile (?q= kept) a phone's keyboard would cover the kept results (RK-K3).
          autoFocus={!asked}
          className={cn(textBoxLook, 'h-12 pr-4 pl-11 text-base')}
        />
      </div>

      <Results query={query} search={search} />
    </div>
  )
}

type ResultsProps = {
  /** What the box holds now. */
  query: string
  /** The search for the address's query; its data may still be the previous query's answer. */
  search: ReturnType<typeof usePlayerSearch>
}

function Results({ query, search }: ResultsProps) {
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
  const failed = search.isFetched && (search.error !== null || search.isPending || search.isPlaceholderData)
  if (failed && !shown) {
    return (
      <div className="content-in flex flex-col items-center gap-4">
        <p role="alert" className="text-center text-muted-foreground">
          {formMessage(lastError, 'A keresés most nem sikerült, próbáld újra.')}
        </p>
        <Button
          disabled={search.isFetching}
          focusableWhenDisabled
          onClick={() => void search.refetch()}
          className="h-11 rounded-full px-5 font-extrabold data-disabled:opacity-50 md:h-10"
        >
          Újrapróbálás
        </Button>
      </div>
    )
  }

  // Nothing to show until this query's answer comes: the first search, or an earlier answer that does not fit.
  if (!shown || shown.players.length === 0) {
    return (
      <div aria-busy="true" className="content-in" style={enterAfter(BELOW_DELAY)}>
        <span className="sr-only">Keresés…</span>
        <ul aria-hidden="true" className={gridClass}>
          {[28, 20, 32, 24, 18, 26].map((width, index) => (
            <li key={index} className={cardClass}>
              <Skeleton className="size-10 rounded-md" />
              <Skeleton className="h-4" style={{ width: width * 4 }} />
            </li>
          ))}
        </ul>
      </div>
    )
  }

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
              state={{ back: { to: `/jatekosok?q=${encodeURIComponent(query)}`, label: 'Vissza a kereséshez' } }}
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
            Még {shown.more > MORE_SHOWN_UP_TO ? `${MORE_SHOWN_UP_TO}+` : countFormat.format(shown.more)} játékos – írj be többet a
            névből
          </li>
        )}
      </ul>
    </>
  )
}
