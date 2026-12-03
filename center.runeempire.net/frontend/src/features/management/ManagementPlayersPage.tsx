import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback, useEffect, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { NoData } from '@/components/app/NoData'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { managementPlayerPage } from '@/features/app/nav'
import { formMessage } from '@/lib/api'
import { budapestDay, budapestDayAndTime, countFormat, dateOrDash } from '@/lib/budapest'
import { useAddressText } from '@/lib/addressText'
import { useLastError } from '@/lib/lastError'
import { cn } from '@/lib/utils'

import { None } from './None'
import { searchableText, useManagementPlayers, type PlayerRow, type PlayersFilters } from './playersApi'
import { Dot, PageTitle, RankTag } from './ui'

const FAILED = 'A játékosokat most nem sikerült betölteni.'
const REFUSED = 'Csak ékezet nélküli betűk, számok és jelek kereshetők.'
const REFUSED_ID = 'management-players-refused'

/** The address's parameters, in the order they are written (so an address reads the same whichever was set first). */
const ADDRESS_KEYS = ['q', 'rang', '2fa', 'allapot', 'oldal'] as const
type AddressKey = (typeof ADDRESS_KEYS)[number]

const TWO_FACTOR_OPTIONS = [
  { value: '', label: '2FA: mind' },
  { value: 'be', label: 'Bekapcsolva' },
  { value: 'ki', label: 'Kikapcsolva' },
] as const

const STATE_OPTIONS = [
  { value: '', label: 'Állapot: mind' },
  { value: 'aktiv', label: 'Aktív' },
  { value: 'zarolva', label: 'Zárolva' },
] as const

/** The table's columns (written in capitals by CSS, so a screen reader reads words, not letters). */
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
 * /management/jatekosok (artboard Players): one search box (name, e-mail or IP start), the Rang / 2FA / Állapot
 * filters and the table, 25 players a page. Everything lives in the address (?q=&rang=&2fa=&allapot=&oldal=), so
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
  const players = useManagementPlayers(filters)
  const error = useLastError(players)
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
    { value: '', label: 'Rang: mind' },
    { value: 'default', label: 'Játékos' },
    ...(data?.rankOptions ?? []).map((rank) => ({ value: rank.group, label: rank.name })),
  ]
  if (filters.rang && !rankOptions.some((option) => option.value === filters.rang)) {
    rankOptions.push({ value: filters.rang, label: filters.rang })
  }

  return (
    <>
      <PageTitle title="Játékosok" />
      <div className="flex flex-col gap-4">
        <section aria-label="Keresés és szűrők" className="flex flex-wrap gap-3">
          <div className="flex min-w-0 flex-[3_1_21rem] flex-col gap-2">
            <label className="flex min-h-11.5 items-center gap-2.5 rounded-xl border border-line bg-card px-3.5 text-muted-foreground transition-colors focus-within:border-primary/60 focus-within:ring-3 focus-within:ring-primary/20">
              <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" className="size-4 shrink-0" />
              <input
                type="search"
                value={text}
                onChange={(event) => setText(event.target.value)}
                aria-label="Keresés"
                aria-describedby={refused ? REFUSED_ID : undefined}
                aria-invalid={refused || undefined}
                placeholder="Név, e-mail vagy IP-cím"
                maxLength={255}
                autoComplete="off"
                spellCheck={false}
                className="h-11 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
              />
            </label>
            {refused && (
              <p id={REFUSED_ID} className="text-sm text-danger">
                {REFUSED}
              </p>
            )}
          </div>
          <FilterSelect label="Rang" value={filters.rang} options={rankOptions} onChange={change('rang')} />
          <FilterSelect label="2FA" value={filters.twoFactor} options={TWO_FACTOR_OPTIONS} onChange={change('2fa')} />
          <FilterSelect label="Állapot" value={filters.allapot} options={STATE_OPTIONS} onChange={change('allapot')} />
        </section>

        {!refused &&
          (!data && players.isFetched ? (
            <p role="alert" className="text-center text-muted-foreground">
              {formMessage(error, FAILED)}
            </p>
          ) : (
            <PlayersTable
              data={data}
              stale={players.isPlaceholderData}
              page={filters.oldal}
              onPage={(page) => change('oldal')(String(page))}
            />
          ))}
      </div>
    </>
  )
}

type FilterSelectProps = {
  label: string
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (value: string) => void
}

/** A native select with its name for screen readers (the visible first option says "<Name>: mind"). */
function FilterSelect({ label, value, options, onChange }: FilterSelectProps) {
  return (
    <label className="flex min-w-0 flex-[1_1_9.5rem]">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11.5 w-full min-w-0 cursor-pointer rounded-xl border border-line bg-card px-3 font-semibold text-foreground transition-colors outline-none focus-visible:border-primary/60 focus-visible:ring-3 focus-visible:ring-primary/20"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

const cellClass = 'border-t border-border px-5 py-3.25 align-middle whitespace-nowrap text-soft'

type TableProps = {
  /** The answer; undefined while the first one is on its way. */
  data: ReturnType<typeof useManagementPlayers>['data']
  /** The answer is the previous filter's or page's, kept while the new one loads. */
  stale: boolean
  /** The page the address asks for: Előző and Következő count from it, not from a kept answer. */
  page: number
  onPage: (page: number) => void
}

/** The table in a box that scrolls sideways on a narrow screen, then the range and the page buttons. */
function PlayersTable({ data, stale, page, onPage }: TableProps) {
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.perPage)) : 1
  const first = data ? (data.page - 1) * data.perPage + 1 : 0
  const range = data && `${countFormat.format(first)}–${countFormat.format(first + data.rows.length - 1)}`

  return (
    <section aria-busy={!data || stale} className="overflow-x-auto rounded-xl border border-border bg-card">
      {!data && <p className="sr-only">Betöltés…</p>}
      <table className={cn('w-full min-w-215 border-collapse transition-opacity', stale && 'opacity-70')}>
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-5 py-3 text-left text-xs font-extrabold tracking-wider whitespace-nowrap text-muted-foreground uppercase"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data && data.rows.length > 0 && data.rows.map((player) => <Row key={player.name} player={player} />)}
          {data && data.rows.length === 0 && data.total === 0 && (
            <tr>
              <td colSpan={COLUMNS.length} className={cn(cellClass, 'text-center text-muted-foreground')}>
                Nincs találat.
              </td>
            </tr>
          )}
          {/* Nothing yet, or a page past the end on its way to the last page. */}
          {(!data || (data.rows.length === 0 && data.total > 0)) && <SkeletonRows />}
        </tbody>
      </table>

      {data && data.rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3.5 text-muted-foreground">
          <span>{`${range} / ${countFormat.format(data.total)}`}</span>
          <div className="flex gap-2">
            <PageButton disabled={page <= 1} onClick={() => onPage(page - 1)}>
              Előző
            </PageButton>
            <PageButton disabled={page >= lastPage} onClick={() => onPage(page + 1)}>
              Következő
            </PageButton>
          </div>
        </div>
      )}
    </section>
  )
}

function Row({ player }: { player: PlayerRow }) {
  return (
    <tr>
      <td className={cellClass}>
        <Link
          to={managementPlayerPage(player.name)}
          className={cn('inline-flex items-center gap-3 rounded-sm font-bold text-foreground hover:text-primary max-md:min-h-11', focusRing)}
        >
          <PlayerHead name={player.name} className="size-8 shrink-0 rounded-sm" />
          {player.name}
        </Link>
      </td>
      <td className={cellClass}>{player.email ?? <None />}</td>
      <td className={cellClass}>{player.rank ? <RankTag rank={player.rank} /> : <NoData />}</td>
      <td className={cellClass}>
        <Status tone={player.two_factor_enabled ? 'ok' : 'off'}>{player.two_factor_enabled ? 'Be' : 'Ki'}</Status>
      </td>
      <td className={cellClass}>
        <Status tone={player.locked ? 'lock' : 'ok'}>{player.locked ? 'Zárolva' : 'Aktív'}</Status>
      </td>
      <td className={cellClass}>
        {player.last_login_at ? (
          dateOrDash(player.last_login_at, budapestDayAndTime)
        ) : (
          <span className="text-muted-foreground">még nem lépett be</span>
        )}
      </td>
      <td className={cellClass}>{player.registered_at ? dateOrDash(player.registered_at, budapestDay) : <None />}</td>
    </tr>
  )
}

function Status({ tone, children }: { tone: 'ok' | 'off' | 'lock'; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Dot tone={tone} />
      {children}
    </span>
  )
}

function PageButton({ disabled, onClick, children }: { disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'min-h-10 cursor-pointer rounded-lg border border-line bg-raised px-3.5 font-bold text-foreground transition-colors hover:bg-sunken disabled:cursor-not-allowed disabled:bg-transparent disabled:text-faint max-md:min-h-11',
        focusRing,
      )}
    >
      {children}
    </button>
  )
}

function SkeletonRows() {
  return [0, 1, 2, 3, 4].map((row) => (
    <tr key={row} aria-hidden="true">
      <td className={cellClass}>
        <div className="flex items-center gap-3">
          <Skeleton className="size-8 shrink-0 rounded-sm" />
          <Skeleton className="h-4 w-24" />
        </div>
      </td>
      {COLUMNS.slice(1).map((column) => (
        <td key={column} className={cellClass}>
          <Skeleton className="h-4 w-16" />
        </td>
      ))}
    </tr>
  ))
}
