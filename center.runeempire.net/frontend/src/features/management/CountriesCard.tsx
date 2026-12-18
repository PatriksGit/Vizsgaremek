import { faEarthEurope } from '@fortawesome/free-solid-svg-icons'
import { type ComponentType, lazy, Suspense, useCallback, useEffect, useState } from 'react'

import { EmptyState } from '@/components/app/EmptyState'
import { Skeleton } from '@/components/ui/skeleton'
import { useIsMobile } from '@/hooks/use-mobile'
import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import { countryName, type CountryRow } from './countries'
import { CountryList } from './CountryList'
import type { ManagementOverview } from './overviewApi'
import { Card, CardFooter, CardHeader } from './ui'

const TITLE = 'Játékosok országonként'

type MapProps = { known: CountryRow[]; onUnavailable: () => void }

/** The map's code could not be downloaded: say so once, and the card drops the map column. */
function MapUnavailable({ onUnavailable }: MapProps) {
  useEffect(onUnavailable, [onUnavailable])
  return null
}

// The map and its path data are their own chunk, asked for only where the map shows (not on phones). A failed download
// (a dropped request, or a deploy that replaced the chunk) leaves the list, like SkinFigure's viewer.
const CountryMap = lazy<ComponentType<MapProps>>(() => import('./CountryMap').catch(() => ({ default: MapUnavailable })))

/** The strip under the map and the list: known accounts, countries, the last 30 days' registrations. */
function Strip({ countries }: { countries: ManagementOverview['countries'] }) {
  const knownTotal = countries.known.reduce((sum, row) => sum + row.count, 0)
  const joined = countries.last_30_days.registrations
  return (
    <CardFooter>
      <p className="flex flex-wrap gap-x-5 gap-y-1 py-3">
        <span>{countFormat.format(knownTotal)} fiók ismert országgal</span>
        <span>{countFormat.format(countries.known.length)} országból</span>
        {/* Green only above zero, like the tile's 7-day line. */}
        <span className={cn(joined > 0 && 'font-semibold text-ok')}>+{countFormat.format(joined)} új (30 nap)</span>
      </p>
    </CardFooter>
  )
}

/** The last 30 days' most common country, in the nominative (Intl gives no Hungarian case endings). */
function Highlight({ top }: { top: string | null }) {
  return (
    <p className="border-t border-border px-5 py-3.5 text-[13.5px] text-soft">
      {top ? (
        <>
          Az elmúlt 30 nap legtöbb regisztrációja: <strong className="font-bold text-foreground">{countryName(top)}</strong>.
        </>
      ) : (
        'Az elmúlt 30 napban nem volt regisztráció ismert országból.'
      )}
    </p>
  )
}

/**
 * The Áttekintés' "Játékosok országonként" card: from lg the map (2/3) beside "Top országok" (1/3), from md to lg
 * stacked, map first; below md only the list (the map's chunk is not even asked for). Then the strip and the highlight.
 * No known country: the empty map (owner, 2026-12-05) beside the empty state with the unknown count, no strip or
 * highlight; on a phone, or when the map's chunk failed, the empty state alone.
 */
export function CountriesCard({ countries }: { countries: ManagementOverview['countries'] | undefined }) {
  const phone = useIsMobile()
  const [mapUnavailable, setMapUnavailable] = useState(false)
  const dropMap = useCallback(() => setMapUnavailable(true), [])

  if (countries === undefined) {
    return (
      <Card aria-label={TITLE}>
        <CardHeader title={TITLE} />
        {[0, 1, 2].map((row) => (
          <div key={row} aria-hidden="true" className="flex items-center gap-3 border-t border-border px-5 py-3.5">
            <Skeleton className="h-4.5 w-6 shrink-0 rounded-[3px]" />
            <Skeleton className="h-4 flex-1" />
          </div>
        ))}
      </Card>
    )
  }

  const empty = countries.known.length === 0
  const map = !phone && !mapUnavailable
  const noCountry = (
    <EmptyState
      icon={faEarthEurope}
      title="Még nincs ismert ország"
      text={`Ismeretlen: ${countFormat.format(countries.unknown)} fiók`}
    />
  )

  if (empty && !map) {
    return (
      <Card aria-label={TITLE}>
        <CardHeader title={TITLE} />
        <div className="border-t border-border">{noCountry}</div>
      </Card>
    )
  }

  return (
    <Card aria-label={TITLE}>
      <CardHeader title={TITLE} />
      <div className={cn('border-t border-border', map && 'lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]')}>
        {map && (
          <div data-map="" className="p-5">
            <Suspense fallback={<Skeleton className="aspect-2/1 w-full rounded-[10px]" />}>
              <CountryMap known={countries.known} onUnavailable={dropMap} />
            </Suspense>
          </div>
        )}
        <div className={cn(map && 'border-t border-border lg:border-t-0 lg:border-l', empty && 'flex flex-col')}>
          {empty ? (
            noCountry
          ) : (
            <>
              <h3 className="flex min-h-12 items-center px-5 text-[13px] font-bold text-muted-foreground">Top országok</h3>
              <CountryList known={countries.known} unknown={countries.unknown} />
            </>
          )}
        </div>
      </div>
      {!empty && (
        <>
          <Strip countries={countries} />
          <Highlight top={countries.last_30_days.top} />
        </>
      )}
    </Card>
  )
}
