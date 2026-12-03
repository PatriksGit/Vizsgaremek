import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

import { useAddressText } from '@/lib/addressText'

import { ManagementLog } from './ManagementLog'
import { LOG_KINDS } from './logKinds'
import type { ActionsFilters } from './logApi'
import { PageTitle } from './ui'

/** The shortest text the backend searches for; a one-letter text asks without it. */
const MIN_SEARCH = 2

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
      <div className="flex flex-col gap-4">
        <section aria-label="Keresés és szűrő" className="flex flex-wrap gap-3">
          <label className="flex min-h-11.5 min-w-0 flex-[3_1_18rem] items-center gap-2.5 rounded-xl border border-line bg-card px-3.5 text-muted-foreground transition-colors focus-within:border-primary/60 focus-within:ring-3 focus-within:ring-primary/20">
            <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" className="size-4 shrink-0" />
            <input
              type="search"
              value={text}
              onChange={(event) => setText(event.target.value)}
              aria-label="Keresés a naplóban"
              placeholder="Játékos, staff vagy érték"
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
              className="h-11 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
            />
          </label>
          <label className="flex min-w-0 flex-[1_1_10rem]">
            <span className="sr-only">Művelet</span>
            <select
              value={kind}
              onChange={(event) => setParams((current) => nextAddress(current, { muvelet: event.target.value }))}
              className="min-h-11.5 w-full min-w-0 cursor-pointer rounded-xl border border-line bg-card px-3 font-semibold text-foreground transition-colors outline-none focus-visible:border-primary/60 focus-visible:ring-3 focus-visible:ring-primary/20"
            >
              <option value="">Művelet: mind</option>
              {LOG_KINDS.map((entry) => (
                <option key={entry.action} value={entry.action}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
        </section>

        <ManagementLog filters={filters} />
      </div>
    </>
  )
}
