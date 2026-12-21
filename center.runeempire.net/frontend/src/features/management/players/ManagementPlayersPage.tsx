import { faFilterCircleXmark } from '@fortawesome/free-solid-svg-icons'
import { useEffect } from 'react'

import { NativeSelect } from '@/components/ui/native-select'
import { Card, NoMatch } from '@/features/management/shared/cards'
import { IconButton, SearchBox } from '@/features/management/shared/controls'
import { loadFailed } from '@/features/management/shared/loadFailed'
import { PageHeader } from '@/features/management/shared/PageHeader'
import { useListAddress } from '@/features/management/shared/useListAddress'
import { useIsMobile } from '@/hooks/useMediaQuery'

import { searchableText, useManagementPlayers, type PlayersFilters } from './playersApi'
import { PlayersList } from './PlayersList'

const REFUSED = 'Csak ékezet nélküli betűk, számok és jelek kereshetők.'
const REFUSED_ID = 'management-players-refused'

/** The address's parameters, in the order they are written (so an address reads the same whichever was set first). */
const ADDRESS_KEYS = ['q', 'rang', '2fa', 'allapot', 'oldal'] as const

/** `short`: what it reads on a phone, where the option alone is too long or says too little. */
type FilterOption<T extends string = string> = { value: T; label: string; short?: string }

const TWO_FACTOR_OPTIONS = [
  { value: '', label: 'mind' },
  { value: 'be', label: 'Bekapcsolva', short: '2FA: Be' },
  { value: 'ki', label: 'Kikapcsolva', short: '2FA: Ki' },
] as const

const STATE_OPTIONS = [
  { value: '', label: 'mind' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'zarolva', label: 'Zárolva' },
] as const

/** A value the address may hold for a select; anything else (a typo, an old link) is "mind". */
function oneOf<T extends string>(value: string | null, options: readonly { value: T }[]): T | '' {
  return options.find((option) => option.value !== '' && option.value === value)?.value ?? ''
}

/** The page: a whole number from 1; anything else is the first page. */
function pageFrom(value: string | null) {
  return value && /^[1-9][0-9]*$/.test(value) ? Number(value) : 1
}

/**
 * /management/jatekosok (artboards Jatekosok, MobilJatekosok): one search box (name, e-mail or IP start), the Rang / 2FA
 * / Állapot filters and the players (PlayersList), 25 a page. Everything lives in the address
 * (?q=&rang=&2fa=&allapot=&oldal=), so Back from a player's page, a bookmark or a shared link shows the same table; the
 * table asks for what the address holds.
 */
export function ManagementPlayersPage() {
  const { params, q, text, setText, query, change, clear } = useListAddress(ADDRESS_KEYS)
  const filters: PlayersFilters = {
    q,
    rang: params.get('rang') ?? '',
    twoFactor: oneOf(params.get('2fa'), TWO_FACTOR_OPTIONS),
    allapot: oneOf(params.get('allapot'), STATE_OPTIONS),
    oldal: pageFrom(params.get('oldal')),
  }
  const phone = useIsMobile()
  const players = useManagementPlayers(filters)
  // A failed filter has no answer: the previous one's count and ranks do not stand in for it.
  const data = loadFailed(players) ? undefined : players.data

  // A page past the end (rows gone meanwhile, an old link) moves to the last page; only on this request's own answer:
  // the previous filter's kept answer has its own total.
  const pastTheEnd = data && !players.isPlaceholderData && data.rows.length === 0 && data.total > 0
  const lastPage = pastTheEnd ? Math.ceil(data.total / data.perPage) : null
  useEffect(() => {
    if (lastPage === null || lastPage === filters.oldal) return
    change('oldal', String(lastPage), { replace: true })
  }, [lastPage, filters.oldal, change])

  // Shown at once while typing: the text the backend would refuse (an accent, a space inside) is never asked.
  const refused = query.length >= 2 && !searchableText(query)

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

  return (
    <>
      <PageHeader title="Játékosok" />
      <div className="flex flex-col gap-4 md:gap-5">
        <section aria-label="Keresés és szűrők" className="flex flex-col gap-3 md:flex-row md:flex-wrap">
          {/* md to lg: the search on its own line, the filters in equal parts under it (2 + 2 otherwise). */}
          <div className="flex min-w-0 flex-col md:basis-full lg:flex-[1_1_13rem]">
            <SearchBox
              label="Keresés"
              placeholder="Név, e-mail vagy IP-cím"
              value={text}
              onChange={setText}
              maxLength={255}
              describedBy={refused ? REFUSED_ID : undefined}
            />
          </div>
          <div className="flex flex-wrap gap-2 md:contents">
            <FilterSelect label="Rang" short={phone} value={filters.rang} options={rankOptions} onChange={(value) => change('rang', value)} />
            <FilterSelect label="2FA" short={phone} value={filters.twoFactor} options={TWO_FACTOR_OPTIONS} onChange={(value) => change('2fa', value)} />
            <FilterSelect label="Állapot" short={phone} value={filters.allapot} options={STATE_OPTIONS} onChange={(value) => change('allapot', value)} />
            {/* Not over an empty list or a refused search, whose own message has the button; phones clear there or in the filters. */}
            {filtered && !phone && !refused && data && data.total > 0 && (
              <IconButton icon={faFilterCircleXmark} label="Szűrők törlése" size="lg" onClick={clear} />
            )}
          </div>
        </section>

        {refused ? (
          // In the list's place, not under the box: a line there pushed the filters down.
          <Card>
            <NoMatch text={<span id={REFUSED_ID}>{REFUSED}</span>} onClear={clear} />
          </Card>
        ) : (
          <PlayersList
            players={players}
            page={filters.oldal}
            onPage={(page) => change('oldal', String(page))}
            filtered={filtered}
            onClear={clear}
          />
        )}
      </div>
    </>
  )
}

type FilterSelectProps = {
  label: string
  /** Below md "mind" reads just the label ("Rang"), as the phone artboard draws it, and a chosen option just its name: "Rang: Sage" was cut. */
  short: boolean
  value: string
  options: readonly FilterOption[]
  onChange: (value: string) => void
}

/**
 * A filter (ui/native-select) named for screen readers by its label. Every option reads "<Label>: <option>" as the
 * closed select does on the canvas (phones: `short`). Wide enough for its longest option in 16 px text (touch screens), and
 * on a phone the first one (Rang) takes the room the other two do not need: "Archmage" and "2FA: Bekapcsolva" were cut.
 */
function FilterSelect({ label, short, value, options, onChange }: FilterSelectProps) {
  function text(option: FilterOption) {
    if (!short) return `${label}: ${option.label}`
    return option.value === '' ? label : (option.short ?? option.label)
  }

  return (
    <NativeSelect
      aria-label={label}
      size="sm"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="min-w-26 flex-1 max-md:first:grow-2 md:min-w-37.5 lg:max-w-48 lg:basis-44"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {text(option)}
        </option>
      ))}
    </NativeSelect>
  )
}
