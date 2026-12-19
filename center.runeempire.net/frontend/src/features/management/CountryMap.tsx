import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import { countryName, fillStep, type CountryRow } from './countries'
import { WORLD_SHAPES } from './worldMap'

/**
 * The fill steps, 1 (fewest players, the faintest gold) to 4 (most players, the strongest gold): one hue, the site gold,
 * over the card at 40 / 60 / 80 / 100 % (an alpha over the card blends in sRGB: #6a5327, #947434, #bf9440, #e9b44c), so
 * on the dark card more players read as more gold. Each step clears 2:1 against the card (2.54, 4.25, 6.65, 9.8) and
 * step 1 clears 2:1 against the empty land (2.09), with OKLab lightness 0.46 / 0.58 / 0.69 / 0.80 in even steps.
 */
const STEP_FILL = { 1: 'fill-primary/40', 2: 'fill-primary/60', 3: 'fill-primary/80', 4: 'fill-primary' } as const
const STEP_SWATCH = { 1: 'bg-primary/40', 2: 'bg-primary/60', 3: 'bg-primary/80', 4: 'bg-primary' } as const
const STEPS = [1, 2, 3, 4] as const

/** The drawn part of the 1000 x 500 world: without Antarctica its lowest fifth is empty. */
const LAND_VIEWBOX = '0 12 1000 398'

/**
 * "Játékosok országonként" as a world map (its own lazy chunk, with the path data): each country with players filled in
 * one of four steps, the rest in the quiet land colour (`--line`, 1.22:1 on the card). One image for assistive tech,
 * named by the top country; a filled country's name and count are its SVG title (the hover text), so the shapes take no
 * keyboard stops: the list beside the map carries the same data. A code with no shape at this scale (Malta) is listed,
 * not drawn. With no known country yet (owner, 2026-12-05) every country is in the land colour and the label says so.
 * The legend is decoration for sighted users (aria-hidden: the label already names the top count), and it is left out
 * when the top count is 1 ("1 [swatches] 1" says nothing) or there is no known country.
 */
export default function CountryMap({ known }: { known: CountryRow[] }) {
  // Sorted by the backend, most accounts first; none yet: undefined.
  const top = known.at(0)
  const counts = new Map(known.map((row) => [row.code, row.count]))
  const label = top
    ? `Játékosok országonként; a legtöbb: ${countryName(top.code)}, ${countFormat.format(top.count)} fiók`
    : 'Játékosok országonként; még nincs ismert ország'

  return (
    <div>
      <svg role="img" aria-label={label} viewBox={LAND_VIEWBOX} className="block h-auto w-full">
        {Object.entries(WORLD_SHAPES).map(([code, path]) => {
          const count = counts.get(code)
          const step = top && count ? fillStep(count, top.count) : undefined
          return (
            <path
              key={code}
              d={path}
              data-step={step}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              // The card's colour as the border: neighbours on the same step stay apart.
              className={cn('stroke-card', step ? STEP_FILL[step] : 'fill-line')}
            >
              {step && <title>{`${countryName(code)}: ${countFormat.format(count ?? 0)} fiók`}</title>}
            </path>
          )
        })}
      </svg>
      {top && top.count > 1 && (
        <div
          data-legend=""
          aria-hidden="true"
          className="mt-3 flex items-center justify-end gap-1.5 text-xs text-muted-foreground tabular-nums"
        >
          <span className="mr-0.5">1</span>
          {STEPS.map((step) => (
            <span key={step} className={cn('h-2.5 w-6 rounded-[3px]', STEP_SWATCH[step])} />
          ))}
          <span className="ml-0.5">{countFormat.format(top.count)}</span>
        </div>
      )}
    </div>
  )
}
