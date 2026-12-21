import { faEarthEurope } from '@fortawesome/free-solid-svg-icons'
import { type ComponentType, lazy, Suspense, useCallback, useEffect, useState } from 'react'

import { EmptyState } from '@/components/app/EmptyState'
import { Skeleton } from '@/components/ui/skeleton'
import { Card, CardFooter, CardRow } from '@/features/management/shared/cards'
import { useIsMobile } from '@/hooks/useMediaQuery'
import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import { countryName, type CountryRow } from './countries'
import { CountryList } from './CountryList'
import type { ManagementOverview } from './overviewApi'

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

/**
 * The one line under the map and the list: known accounts, countries, the last 30 days' registrations and their most
 * common country (in the nominative: Intl gives no Hungarian case endings).
 */
function Strip({ countries }: { countries: ManagementOverview['countries'] }) {
  const knownTotal = countries.known.reduce((sum, row) => sum + row.count, 0)
  const { registrations: joined, top } = countries.last_30_days
  return (
    <CardFooter>
      <div className="flex w-full flex-wrap gap-x-5 gap-y-1 py-1">
        <span>{countFormat.format(knownTotal)} fiók ismert országgal</span>
        <span>{countFormat.format(countries.known.length)} országból</span>
        {/* Green only above zero, like the tile's 7-day line. */}
        <span className={cn(joined > 0 && 'font-semibold text-ok')}>+{countFormat.format(joined)} új (30 nap)</span>
        <p className="text-soft lg:ml-auto">
          {top ? (
            <>
              Az elmúlt 30 nap legtöbb regisztrációja: <strong className="font-bold text-foreground">{countryName(top)}</strong>.
            </>
          ) : (
            'Az elmúlt 30 napban nem volt regisztráció ismert országból.'
          )}
        </p>
      </div>
    </CardFooter>
  )
}

/** From lg the map (2/3) beside the list (1/3); the same while loading. */
const columnsClass = 'lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'
const mapColumnClass = 'p-5 lg:flex lg:flex-col lg:justify-center'
const besideMapClass = 'border-t border-border lg:border-t-0 lg:border-l'

/** The map's place until its code and the numbers are here. */
function MapSkeleton() {
  return <Skeleton className="aspect-1000/398 w-full rounded-[10px]" />
}

/** The card while the overview loads: the map's place (not on phones) and a few rows, a flag and a name each. */
function Loading() {
  return (
    <div aria-hidden="true" className={cn('border-t border-border', columnsClass)}>
      <div className={cn(mapColumnClass, 'max-md:hidden')}>
        <MapSkeleton />
      </div>
      <div className={cn(besideMapClass, 'max-md:border-t-0')}>
        <div className="flex min-h-12 items-center px-5">
          <Skeleton className="h-4 w-24" />
        </div>
        {[0, 1, 2, 3, 4].map((row) => (
          <CardRow key={row} className="min-h-14 py-2.5">
            <Skeleton className="h-4.5 w-6 shrink-0 rounded-[3px]" />
            <Skeleton className="h-4 flex-1" />
          </CardRow>
        ))}
      </div>
    </div>
  )
}

/**
 * From lg the map (2/3) beside "Top országok" (1/3), from md to lg stacked, map first; below md only the list (the map's
 * chunk is not even asked for). Then the strip.
 * No known country: the empty map (owner, 2026-12-05) beside the empty state with the unknown count, no strip;
 * on a phone, or when the map's chunk failed, the empty state alone.
 */
function Countries({ countries }: { countries: ManagementOverview['countries'] }) {
  const phone = useIsMobile()
  const [mapUnavailable, setMapUnavailable] = useState(false)
  const dropMap = useCallback(() => setMapUnavailable(true), [])
  const empty = countries.known.length === 0
  const map = !phone && !mapUnavailable

  return (
    <>
      <div className={cn('border-t border-border', map && columnsClass)}>
        {map && (
          <div data-map="" className={mapColumnClass}>
            <Suspense fallback={<MapSkeleton />}>
              <CountryMap known={countries.known} onUnavailable={dropMap} />
            </Suspense>
          </div>
        )}
        <div className={cn(map && besideMapClass, empty && 'flex flex-col')}>
          {empty ? (
            <EmptyState
              icon={faEarthEurope}
              title="Még nincs ismert ország"
              text={`Ismeretlen: ${countFormat.format(countries.unknown)} fiók`}
            />
          ) : (
            <>
              <h3 className="flex min-h-12 items-center px-5 text-[13px] font-bold text-muted-foreground">Top országok</h3>
              <CountryList known={countries.known} unknown={countries.unknown} />
            </>
          )}
        </div>
      </div>
      {!empty && <Strip countries={countries} />}
    </>
  )
}

/** The Áttekintés' "Játékosok országonként" card. */
export function CountriesCard({ countries }: { countries: ManagementOverview['countries'] | undefined }) {
  return (
    <Card aria-label={TITLE} title={TITLE}>
      {countries ? <Countries countries={countries} /> : <Loading />}
    </Card>
  )
}
