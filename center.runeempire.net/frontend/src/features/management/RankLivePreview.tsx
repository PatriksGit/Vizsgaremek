import { useId } from 'react'

import { rankColor } from '@/components/app/rankColor'
import type { Rank } from '@/features/ranks/api'
import { Markdown } from '@/features/ranks/Markdown'
import { BuyBox, RankBanner } from '@/features/ranks/RankParts'
import { RankPreview } from '@/features/ranks/RankPreview'
import { accentVars } from '@/features/ranks/shop'

import { HEX_COLOR, type RankFormValues } from './rankSchema'

type RankLivePreviewProps = {
  /** The form as typed, half-typed values included. */
  values: RankFormValues
  group: string
  /** LuckPerms' meta colour of the group; null when it has none (or there is no rank yet). */
  luckpermsColor: string | null
  /** The stored files on the edit page, the picked files' object URLs on the create page. */
  gifUrl: string | null
  prefixUrl: string | null
}

/** A typed price as the preview shows it: a whole number above 0, anything else (half-typed, empty) 0. */
function runes(typed: string): number {
  const value = typed.trim()
  return /^\d+$/.test(value) ? Number(value) : 0
}

/**
 * The colour that would show in the shop: the typed hex in own mode once it is a full one, else LuckPerms' own; null
 * (accentVars: the site gold) when there is neither.
 */
function shownColor(values: RankFormValues, luckpermsColor: string | null): string | null {
  return values.colorMode === 'own' && HEX_COLOR.test(values.color.trim()) ? values.color.trim() : luckpermsColor
}

/**
 * The rank editor's "ELŐNÉZET" (artboard RankEdit, Task 14): the shop's own card look built from the typed values,
 * with the shop's real parts (RankBanner, RankPreview, BuyBox, Markdown) in the colour that would show. Never throws
 * on a half-typed value; "Megveszem" is disabled (BuyBox preview). It sits beside the <form>, never inside it: Enter
 * on its duration switch must not submit the form.
 */
export function RankLivePreview({ values, group, luckpermsColor, gifUrl, prefixUrl }: RankLivePreviewProps) {
  const titleId = useId()
  const color = shownColor(values, luckpermsColor)
  const rank: Rank = {
    group,
    name: values.name.trim(),
    details: values.details,
    gifUrl,
    prefixUrl,
    prices: [
      { days: 30, runes: runes(values.price30) },
      { days: 90, runes: runes(values.price90) },
    ],
    seasonEndsAt: null,
    color,
  }

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-3">
      {/* A word for a screen reader, capitals for the eye (CSS). */}
      <h2 id={titleId} className="text-xs font-extrabold tracking-widest text-muted-foreground uppercase">
        Előnézet
      </h2>
      {/* RankCard's look (features/ranks): the stripe, the tinted GIF strip, the name, the in-game line, BuyBox. */}
      <article
        style={accentVars(rank.color)}
        className="flex flex-col overflow-hidden rounded-2xl border border-(--c)/35 bg-card shadow-[inset_0_1px_0_rgb(255_255_255/0.04),0_1px_2px_rgb(0_0_0/0.35)]"
      >
        <span aria-hidden="true" className="h-0.75 flex-none bg-(--c)" />
        <div className="border-b border-border bg-[color:color-mix(in_oklab,var(--c)_12%,var(--background))] p-2">
          <RankBanner rank={rank} className="min-h-0" />
        </div>
        <div className="flex flex-col gap-3 p-4 sm:px-5">
          <h3
            className="text-center font-heading text-2xl leading-tight font-bold wrap-anywhere text-foreground"
            style={rankColor(rank.color)}
          >
            {rank.name}
          </h3>
          <RankPreview rank={rank} />
          <div className="flex flex-col gap-3 border-t border-border pt-3">
            <BuyBox rank={rank} owned={false} onBuy={() => {}} preview />
          </div>
          <div className="border-t border-border pt-4 wrap-anywhere">
            <Markdown>{rank.details}</Markdown>
          </div>
        </div>
      </article>
    </section>
  )
}
