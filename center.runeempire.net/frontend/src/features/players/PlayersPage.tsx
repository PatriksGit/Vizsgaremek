import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

import { InputIcon } from '@/components/app/InputIcon'
import { textBoxLook } from '@/components/app/interactive'
import { PageTitle } from '@/components/app/PageTitle'
import { useAddressText } from '@/hooks/useAddressText'
import { enterAfter } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { NAME_MAX_LENGTH, SEARCH_PLACEHOLDER, usePlayerSearch } from './api'
import { PlayerResults } from './PlayerResults'

/** The search box arrives after the title and before what is under it (PlayerResults). */
const SEARCH_DELAY = 200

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
  // The box follows an address change it did not write itself (the menu's Játékosok link on this page, Back); the
  // query is written to the address once typing pauses, and the search follows the address.
  const writeText = useCallback((q: string) => setParams(q ? { q } : {}, { replace: true }), [setParams])
  const { text, setText, query } = useAddressText(asked, writeText)

  const search = usePlayerSearch(asked)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 lg:mt-6">
      <PageTitle>Játékosok</PageTitle>

      <div className="content-in relative mx-auto w-full max-w-xl" style={enterAfter(SEARCH_DELAY)}>
        <InputIcon icon={faMagnifyingGlass} className="left-4" />
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={SEARCH_PLACEHOLDER}
          aria-label="Játékosnév"
          maxLength={NAME_MAX_LENGTH}
          autoComplete="off"
          spellCheck={false}
          // Only an empty search: back from a profile (?q= kept) a phone's keyboard would cover the kept results.
          autoFocus={!asked}
          className={cn(textBoxLook, 'h-12 pr-4 pl-11 text-base')}
        />
      </div>

      <PlayerResults query={query} search={search} />
    </div>
  )
}
