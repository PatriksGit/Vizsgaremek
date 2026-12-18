import { faChevronRight, faMagnifyingGlass, faUsers } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'

import { EmptyState } from '@/components/app/EmptyState'
import { NoData } from '@/components/app/NoData'
import { PlayerHead } from '@/components/app/PlayerHead'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { managementPlayerPage } from '@/features/app/nav'
import { useIsMobile } from '@/hooks/use-mobile'
import { budapestDayAndTime, budapestShortDay, countFormat, dateOrDash } from '@/lib/budapest'
import { useAddressText } from '@/lib/addressText'
import { cn } from '@/lib/utils'

import { ghostButtonClass, rowLinkClass, secondaryButtonClass, smallButtonClass, tableClass, tdClass, thClass } from './look'
import { None } from './None'
import { searchableText, useManagementPlayers, type PlayerRow, type PlayersFilters } from './playersApi'
import { Card, CardFooter, Dot, LoadError, PageHeader, RankMark, ScrollX, SearchBox, Tag } from './ui'
import { useCompactList } from './useCompactList'

const FAILED = 'Nem sikerült betölteni a játékosokat.'
const REFUSED = 'Csak ékezet nélküli betűk, számok és jelek kereshetők.'
const REFUSED_ID = 'management-players-refused'

/** The address's parameters, in the order they are written (so an address reads the same whichever was set first). */
const ADDRESS_KEYS = ['q', 'rang', '2fa', 'allapot', 'oldal'] as const
type AddressKey = (typeof ADDRESS_KEYS)[number]

const TWO_FACTOR_OPTIONS = [
  { value: '', label: 'mind' },
  { value: 'be', label: 'Bekapcsolva' },
  { value: 'ki', label: 'Kikapcsolva' },
] as const

const STATE_OPTIONS = [
  { value: '', label: 'mind' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'zarolva', label: 'Zárolva' },
] as const

/**
 * The table's columns (written in capitals by CSS, so a screen reader reads words, not letters). Below xl "Regisztrált"
 * hides (the player page shows it) and the e-mail is capped narrower, so long rank names and e-mails still fit the
 * 846 px card at 1024 px.
 */
const COLUMNS = ['Játékos', 'E-mail', 'Rang', '2FA', 'Állapot', 'Utolsó belépés', 'Regisztrált']

/** A value the address may hold for a select; anything else (a typo, an old link) is "mind". */
function oneOf<T extends string>(value: string | null, options: readonly { value: T }[]): T | '' {
  return options.find((option) => option.value !== '' && option.value === value)?.value ?? ''
}

/** The page: a whole number from 1; anything else is the first page. */
function pageFrom(value: string | null) {
  return value && /^[1-9][0-9]*$/.test(value) ? Number(value) : 1
}

/**
 * The next address: the current one with the changes, written in ADDRESS_KEYS' order, empty values and the first
 * page left out. Any change but the page's own drops the page: a new search or filter starts on the first page.
 */
function nextAddress(current: URLSearchParams, changes: Partial<Record<AddressKey, string>>) {
  const pageOnly = Object.keys(changes).every((key) => key === 'oldal')
  const next = new URLSearchParams()
  for (const key of ADDRESS_KEYS) {
    if (key === 'oldal' && !pageOnly) continue
    const value = key in changes ? changes[key] : current.get(key)
    if (value && !(key === 'oldal' && value === '1')) next.set(key, value)
  }
  return next
}

/**
 * /management/jatekosok (artboards Jatekosok, MobilJatekosok): one search box (name, e-mail or IP start), the Rang / 2FA
 * / Állapot filters and the players, 25 a page: a table from lg, a card list below it (one tree, chosen by useCompactList). Everything lives in the address (?q=&rang=&2fa=&allapot=&oldal=), so
 * Back from a player's page, a bookmark or a shared link shows the same table; the table asks for what the address
 * holds.
 */
export function ManagementPlayersPage() {
  const [params, setParams] = useSearchParams()
  const asked = params.get('q') ?? ''
  // The text is written to the address once typing pauses. setParams is rebuilt for every address, so a filter picked
  // meanwhile restarts the wait and is kept: the write starts from the latest address.
  const writeText = useCallback((q: string) => setParams((current) => nextAddress(current, { q }), { replace: true }), [setParams])
  const { text, setText, query } = useAddressText(asked, writeText)

  // A text of one character asks without it (it would match too much to mean anything); the backend trims as well.
  const askedText = asked.trim()
  const filters: PlayersFilters = {
    q: askedText.length < 2 ? '' : askedText,
    rang: params.get('rang') ?? '',
    twoFactor: oneOf(params.get('2fa'), TWO_FACTOR_OPTIONS),
    allapot: oneOf(params.get('allapot'), STATE_OPTIONS),
    oldal: pageFrom(params.get('oldal')),
  }
  const phone = useIsMobile()
  const cards = useCompactList()
  const players = useManagementPlayers(filters)
  const data = players.data

  // A page past the end (rows gone meanwhile, an old link) moves to the last page; only on this request's own answer:
  // the previous filter's kept answer has its own total.
  const pastTheEnd = data && !players.isPlaceholderData && data.rows.length === 0 && data.total > 0
  const lastPage = pastTheEnd ? Math.ceil(data.total / data.perPage) : null
  useEffect(() => {
    if (lastPage === null || lastPage === filters.oldal) return
    setParams((current) => nextAddress(current, { oldal: String(lastPage) }), { replace: true })
  }, [lastPage, filters.oldal, setParams])

  // Shown at once while typing: the text the backend would refuse (an accent, a space inside) is never asked.
  const refused = query.length >= 2 && !searchableText(query)
  const change = (key: AddressKey) => (value: string) => setParams((current) => nextAddress(current, { [key]: value }))

  // The address's rank is always an option, before the answer too and when nobody holds it any more: the select
  // never says "mind" over a filtered list.
  const rankOptions = [
    { value: '', label: 'mind' },
    { value: 'default', label: 'Játékos' },
    ...(data?.rankOptions ?? []).map((rank) => ({ value: rank.group, label: rank.name })),
  ]
  if (filters.rang && !rankOptions.some((option) => option.value === filters.rang)) {
    rankOptions.push({ value: filters.rang, label: filters.rang })
  }

  // A search or filter is set: an empty answer is "nothing fits", not "nobody yet".
  const filtered = Boolean(filters.q || filters.rang || filters.twoFactor || filters.allapot)
  // The box too, not only the address: text typed a moment ago would write itself back.
  const clear = () => {
    setText('')
    setParams(() => new URLSearchParams())
  }

  return (
    <>
      <PageHeader title="Játékosok" />
      <div className="flex flex-col gap-4 md:gap-5">
        <section aria-label="Keresés és szűrők" className="flex flex-col gap-2.5 md:flex-row md:flex-wrap md:gap-3">
          {/* md to lg: the search on its own line, the filters in equal parts under it (2 + 2 otherwise). */}
          <div className="flex min-w-0 flex-col gap-2 md:basis-full lg:flex-[1_1_17.5rem]">
            <SearchBox
              label="Keresés"
              placeholder="Név, e-mail vagy IP-cím"
              value={text}
              onChange={setText}
              maxLength={255}
              describedBy={refused ? REFUSED_ID : undefined}
            />
            {refused && (
              <p id={REFUSED_ID} className="text-sm text-danger">
                {REFUSED}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2 md:contents">
            <FilterSelect label="Rang" short={phone} value={filters.rang} options={rankOptions} onChange={change('rang')} />
            <FilterSelect label="2FA" short={phone} value={filters.twoFactor} options={TWO_FACTOR_OPTIONS} onChange={change('2fa')} />
            <FilterSelect label="Állapot" short={phone} value={filters.allapot} options={STATE_OPTIONS} onChange={change('allapot')} />
            {/* Not over an empty list, whose own message has the button; phones clear there or in the filters. */}
            {filtered && !phone && data && data.total > 0 && (
              <button type="button" onClick={clear} className={ghostButtonClass}>
                Szűrők törlése
              </button>
            )}
          </div>
        </section>

        {!refused &&
          (!data && players.isFetched ? (
            <Card>
              <LoadError message={FAILED} onRetry={() => void players.refetch()} retrying={players.isFetching} />
            </Card>
          ) : (
            <PlayersList
              data={data}
              stale={players.isPlaceholderData}
              page={filters.oldal}
              onPage={(page) => change('oldal')(String(page))}
              cards={cards}
              filtered={filtered}
              onClear={clear}
            />
          ))}
      </div>
    </>
  )
}

type FilterSelectProps = {
  label: string
  /** Below md the "mind" option reads just the label ("Rang"), as the phone artboard draws it. */
  short: boolean
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (value: string) => void
}

/**
 * A filter (ui/native-select) named for screen readers by its label. Every option reads "<Label>: <option>" as the
 * closed select does on the canvas.
 */
function FilterSelect({ label, short, value, options, onChange }: FilterSelectProps) {
  return (
    <NativeSelect
      aria-label={label}
      size="sm"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="min-w-26 flex-1 md:min-w-37.5 lg:shrink lg:grow-0 lg:basis-47.5"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.value === '' && short ? label : `${label}: ${option.label}`}
        </option>
      ))}
    </NativeSelect>
  )
}

/** The link that is the whole row or card: the name, stretched over its positioned parent by a pseudo-element. */
const stretchedLink = "after:absolute after:inset-0 after:content-['']"

type ListProps = {
  /** The answer; undefined while the first one is on its way. */
  data: ReturnType<typeof useManagementPlayers>['data']
  /** The answer is the previous filter's or page's, kept while the new one loads. */
  stale: boolean
  /** The page the address asks for: Előző and Következő count from it, not from a kept answer. */
  page: number
  onPage: (page: number) => void
  /** The card list instead of the table (phones and below lg: useCompactList). */
  cards: boolean
  filtered: boolean
  onClear: () => void
}

/** The players (table or cards), then the footer: the count and, only past one page, the range and the page buttons. */
function PlayersList({ data, stale, page, onPage, cards, filtered, onClear }: ListProps) {
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.perPage)) : 1
  const first = data ? (data.page - 1) * data.perPage + 1 : 0
  const range = data && `${countFormat.format(first)}–${countFormat.format(first + data.rows.length - 1)}`
  const rows = data?.rows ?? []
  const loading = !data || (data.rows.length === 0 && data.total > 0)
  const empty = data !== undefined && data.rows.length === 0 && data.total === 0

  return (
    <Card aria-busy={!data || stale}>
      {!data && <p className="sr-only">Betöltés…</p>}
      {empty ? (
        filtered ? (
          <EmptyState icon={faMagnifyingGlass} title="Nincs találat" text="Erre a keresésre és szűrésre egy játékos sem illik.">
            <button type="button" onClick={onClear} className={secondaryButtonClass}>
              Szűrők törlése
            </button>
          </EmptyState>
        ) : (
          <EmptyState icon={faUsers} title="Még nincs játékos" text="Az első regisztráció után itt jelenik meg." />
        )
      ) : cards ? (
        <ul className={cn('transition-opacity', stale && 'opacity-70')}>
          {rows.map((player) => (
            <PlayerCard key={player.name} player={player} />
          ))}
          {loading && <SkeletonCards />}
        </ul>
      ) : (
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
      )}

      {data && !loading && (
        <CardFooter>
          <span className={cn(data.total > data.perPage && 'max-md:hidden')}>{`${countFormat.format(data.total)} játékos`}</span>
          {data.total > data.perPage && (
            <div className="ml-auto flex items-center gap-3 max-md:w-full">
              {/* On a phone the range stands in the count's place: it says the page and the total at once. */}
              <span className="tabular-nums max-md:mr-auto">{`${range} / ${countFormat.format(data.total)}`}</span>
              <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className={smallButtonClass}>
                Előző
              </button>
              <button type="button" disabled={page >= lastPage} onClick={() => onPage(page + 1)} className={smallButtonClass}>
                Következő
              </button>
            </div>
          )}
        </CardFooter>
      )}
    </Card>
  )
}

function lastLogin(player: PlayerRow) {
  return player.last_login_at ? dateOrDash(player.last_login_at, budapestDayAndTime) : null
}

function Row({ player }: { player: PlayerRow }) {
  const login = lastLogin(player)
  return (
    <tr className="group fade-in relative transition-colors hover:bg-raised">
      <td className={tdClass}>
        <Link to={managementPlayerPage(player.name)} className={cn(rowLinkClass, 'group-hover:text-primary', stretchedLink)}>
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
        {login ?? <span className="text-muted-foreground">Még nem lépett be</span>}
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

/** A tag in a phone card: it may wrap inside the card instead of running over the chevron at a large text size. */
const cardTagClass = 'max-w-full whitespace-normal wrap-anywhere'

/**
 * One phone card: the head, the name (and Online), the tags on a line of their own, the e-mail, the last login; the whole
 * card is the one link, so the name needs no 44 px of its own. The tags never share the name's line -- why: a rank image
 * has no width until it loads, so the line wrapped again and the list jumped (layout shift 0.16 at 390 px).
 */
function PlayerCard({ player }: { player: PlayerRow }) {
  const login = lastLogin(player)
  const showRank = player.rank && player.rank.group !== 'default'
  return (
    <li className="group fade-in relative flex min-h-19 items-center gap-3 border-t border-border py-2.5 pr-3 pl-4 text-[12.5px] text-muted-foreground first:border-t-0">
      <PlayerHead name={player.name} className="size-9 shrink-0 rounded-md" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.75">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link to={managementPlayerPage(player.name)} className={cn(rowLinkClass, 'text-[14.5px] max-md:min-h-0', stretchedLink)}>
            <span className="wrap-anywhere">{player.name}</span>
          </Link>
          {player.online && (
            <span className="inline-flex items-center gap-1.5 text-soft">
              <Dot tone="ok" />
              Online
            </span>
          )}
        </div>
        {(showRank || player.locked) && (
          <div className="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1">
            {player.locked && <Tag tone="danger" className={cardTagClass}>Zárolva</Tag>}
            {showRank && <RankMark rank={player.rank!} className="max-w-full" tagClassName={cardTagClass} />}
          </div>
        )}
        <span className="wrap-anywhere">{player.email ?? <None />}</span>
        <span>{login ? `Utolsó belépés: ${login}` : 'Még nem lépett be'}</span>
      </div>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" className="size-3.5 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
    </li>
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

function SkeletonCards() {
  return [0, 1, 2, 3, 4].map((row) => (
    <li key={row} aria-hidden="true" className="flex min-h-19 items-center gap-3 border-t border-border py-2.5 pr-3 pl-4 first:border-t-0">
      <Skeleton className="size-9 shrink-0 rounded-md" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-36" />
      </div>
    </li>
  ))
}
