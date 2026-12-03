import { faChevronDown } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

import { useAddressText } from '@/lib/addressText'

import { ManagementLog } from './ManagementLog'
import { LOG_KINDS } from './logKinds'
import type { ActionsFilters } from './logApi'
import { selectClass } from './look'
import { PageTitle, SearchBox } from './ui'

/** The shortest text the backend searches for; a one-letter text asks without it. */
const MIN_SEARCH = 2
/** The longest text the backend accepts (q is max:64); the box stops there. */
const MAX_SEARCH = 64

/** The address's parameters (?q=&muvelet=): the text and the action kind. */
function nextAddress(current: URLSearchParams, changes: { q?: string; muvelet?: string }) {
  const next = new URLSearchParams()
  const q = changes.q ?? current.get('q')
  const muvelet = changes.muvelet ?? current.get('muvelet')
  if (q) next.set('q', q)
  if (muvelet) next.set('muvelet', muvelet)
  return next
}

/**
 * /management/naplo (artboard Log): a search box (player, staff or value) and an action filter, both held in the address
 * (?q=&muvelet=), then (ManagementLog) every staff action in one card, grouped by Budapest day, newest first, 25 at a time.
 */
export function ManagementLogPage() {
  const [params, setParams] = useSearchParams()
  const asked = params.get('q') ?? ''
  const writeText = useCallback((q: string) => setParams((current) => nextAddress(current, { q }), { replace: true }), [setParams])
  const { text, setText } = useAddressText(asked, writeText)

  const askedText = asked.trim()
  const muvelet = params.get('muvelet')
  const kind = LOG_KINDS.find((entry) => entry.action === muvelet)?.action ?? ''
  const filters: ActionsFilters = { q: askedText.length < MIN_SEARCH ? '' : askedText, kind }

  return (
    <>
      <PageTitle title="Napló" />
      <div className="flex flex-col gap-4 md:gap-5">
        <section aria-label="Keresés és szűrő" className="flex flex-col gap-3 md:flex-row md:flex-wrap">
          <div className="flex min-w-0 flex-col md:flex-[1_1_17.5rem]">
            <SearchBox label="Keresés a naplóban" placeholder="Játékos, staff vagy érték" value={text} onChange={setText} maxLength={MAX_SEARCH} />
          </div>
          <label className="relative flex min-w-0 md:min-w-37.5 md:flex-[0_1_11.875rem]">
            <span className="sr-only">Művelet</span>
            <select value={kind} onChange={(event) => setParams((current) => nextAddress(current, { muvelet: event.target.value }))} className={selectClass}>
              <option value="">Művelet: mind</option>
              {LOG_KINDS.map((entry) => (
                <option key={entry.action} value={entry.action}>
                  {entry.label}
                </option>
              ))}
            </select>
            <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          </label>
        </section>

        <ManagementLog filters={filters} />
      </div>
    </>
  )
}
