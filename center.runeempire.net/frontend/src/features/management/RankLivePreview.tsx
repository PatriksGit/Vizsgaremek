import { rankColor } from '@/components/app/rankColor'
import type { Rank } from '@/features/ranks/api'
import { Markdown } from '@/features/ranks/Markdown'
import { BuyBox } from '@/features/ranks/BuyBox'
import { BannerStrip, SeasonDate } from '@/features/ranks/RankParts'
import { RankPreview } from '@/features/ranks/RankPreview'
import { accentVars, HEX_COLOR } from '@/features/ranks/shop'

import { previewPrices, typedRunes } from './priceRows'
import { seasonProblem, type RankFormValues } from './rankSchema'

type RankLivePreviewProps = {
  /** The form as typed, half-typed values included. */
  values: RankFormValues
  /** LuckPerms' meta colour of the group; null when it has none (or there is no rank yet). */
  luckpermsColor: string | null
  /** The stored files on the edit page, the picked files' object URLs on the create page. */
  gifUrl: string | null
  prefixUrl: string | null
}

/**
 * The colour that would show in the shop: the typed hex in own mode once it is a full one, else LuckPerms' own; null
 * (accentVars: the site gold) when there is neither.
 */
function shownColor(values: RankFormValues, luckpermsColor: string | null): string | null {
  return values.colorMode === 'own' && HEX_COLOR.test(values.color.trim()) ? values.color.trim() : luckpermsColor
}

/**
 * The typed season's last day as the shop writes it ("2026.12.26-ig"), or null for a year-round rank or a date not
 * accepted yet. Only the picked day reformatted: no clock, no time zone (the backend converts; review 2026-12-04 A2-K1).
 */
function seasonText(values: RankFormValues): string | null {
  if (!values.seasonal || seasonProblem(values.seasonEndsOn) !== null) return null
  return `${values.seasonEndsOn.replaceAll('-', '.')}-ig`
}

/**
 * The rank editor's "Előnézet" card (artboard RankEdit, Task 14; inside the popup since the 2026-12-03 restyle,
 * RangElonezet): the shop's own card look built from the typed values, with the shop's real parts (BannerStrip,
 * RankPreview, BuyBox, Markdown) in the colour that would show. No heading, frame or colour stripe of its own: the
 * popup titled "Előnézet" (RankForm) is its frame and its name. Never throws on a half-typed value (a price
 * that is not a whole number yet shows 0); "Megveszem" is disabled (BuyBox without onBuy).
 */
export function RankLivePreview({ values, luckpermsColor, gifUrl, prefixUrl }: RankLivePreviewProps) {
  const rank: Rank = {
    group: values.group,
    name: values.name.trim(),
    details: values.details,
    gifUrl,
    prefixUrl,
    // The one price of a permanent rank, or the rows with valid days, each days value once (the shop keys its options by
    // days), shortest first.
    prices: values.permanent ? [{ days: null, runes: typedRunes(values.permanentRunes) }] : previewPrices(values.prices),
    seasonEndsAt: null,
    color: shownColor(values, luckpermsColor),
  }

  const season = seasonText(values)

  // RankCard's look (features/ranks) inside the popup: the tinted GIF strip, the name, the season, the in-game line, BuyBox.
  return (
    <article style={accentVars(rank.color)} className="flex min-w-0 flex-col">
      <BannerStrip rank={rank} seasonal={season !== null} className="p-3" />
      <div className="flex flex-col gap-4 p-5">
        <h3
          className="text-center font-heading text-2xl leading-tight font-bold wrap-anywhere text-foreground"
          style={rankColor(rank.color)}
        >
          {rank.name || <span className="text-muted-foreground">Új rang</span>}
        </h3>
        {season && (
          <div className="-mt-2 flex justify-center">
            <SeasonDate text={season} />
          </div>
        )}
        <RankPreview rank={rank} />
        <div className="flex flex-col gap-3 border-t border-border pt-3">
          <BuyBox rank={rank} />
        </div>
        {rank.details.trim() && (
          <div className="border-t border-border pt-4 wrap-anywhere">
            <Markdown>{rank.details}</Markdown>
          </div>
        )}
      </div>
    </article>
  )
}
