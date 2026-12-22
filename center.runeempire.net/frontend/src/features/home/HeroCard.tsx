import { CalendarDays } from 'lucide-react'

import { FitLine } from '@/components/app/FitLine'
import { Panel } from '@/components/app/Panel'
import { Pill } from '@/components/app/Pill'
import { Skeleton } from '@/components/ui/skeleton'
import { budapestLongDay, dateOrDash } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'

import type { Streak } from './api'
import { SkinFigure } from './SkinFigure'
import { StreakPanel } from './StreakPanel'
import type { DashboardWording } from './wording'

/**
 * The top of the overview, on a picture of the server's lit spawn: the greeting,
 * the player's name and the day they joined on the left, their skin as a 3D
 * figure to the right of the name (the middle of the card on wide screens),
 * and this week's login streak in a small box of its own on the right
 * (under them on narrower screens). The same card tops another player's
 * profile, with a line naming the page instead of the greeting.
 */
export function HeroCard({
  label,
  greeting,
  name,
  registeredAt,
  streak,
  streakText,
  asOf,
}: {
  /** The card's name for screen readers (wording.ts). */
  label: string
  /** The small line above the name. */
  greeting: string
  name?: string
  /** undefined while it loads: its place is kept, so the name stays where it is. */
  registeredAt?: string | null
  streak?: Streak | null
  /** The streak boxes' words to or about the player (wording.ts). */
  streakText: DashboardWording['streak']
  /** The server's moment of the stats (their answeredAt). */
  asOf: Date
}) {
  const joined = registeredAt && dateOrDash(registeredAt, budapestLongDay)

  return (
    <Panel
      as="section"
      aria-label={label}
      className="@container card-rise relative isolate flex flex-wrap items-center justify-between gap-4 overflow-hidden p-5 md:p-6 xl:min-h-57.5 xl:gap-6"
    >
      {/* In a layer of its own: a bare <picture> (its <source>) would take a slot in the row and push the name inwards. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20">
        <picture>
          <source media="(min-width: 768px)" srcSet="/backgrounds/hero-spawn.webp" />
          <img src="/backgrounds/hero-spawn-mobile.webp" alt="" className="size-full object-cover object-[center_60%] md:object-center" />
        </picture>
      </div>
      {/* Darkest behind the text: from the top on phones, from the left on wide screens. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-b from-background/65 via-background/50 to-background/85 xl:bg-linear-to-r xl:from-background/90 xl:via-background/20 xl:via-60% xl:to-background/30"
      />

      {/* With large browser text on a phone the words do not fit beside the figure: it goes under them. */}
      <div
        className="content-in flex min-w-0 flex-[1_1_0] flex-col gap-1 @max-[10.5rem]:basis-full md:gap-2 xl:max-w-md xl:flex-none"
        style={enterAfter(400)}
      >
        <p className="text-[0.8125rem] font-semibold text-soft">{greeting}</p>
        {/* A Minecraft name is one word: never broken mid-word ("ClaudeTes / zt"), it shrinks to the column. */}
        <h1 className="font-heading text-4xl leading-[1.05] font-bold tracking-tight text-foreground md:text-[3.25rem]">
          <FitLine>{name}</FitLine>
        </h1>
        {registeredAt === undefined && <Skeleton className="h-4 w-40 md:mt-2 md:h-7 md:w-56 md:rounded-full" />}
        {joined && (
          <>
            {/* Phones: a plain line. */}
            <p className="text-xs text-soft md:hidden">
              Csatlakozott: <strong className="whitespace-nowrap text-foreground @max-[10.5rem]:whitespace-normal">{joined}</strong>
            </p>
            {/* At most one break, between the label and the date (a narrow column at 768 px), and it grows with it. */}
            <Pill tone="neutral" className="mt-2 hidden min-h-7 self-start py-1 font-semibold md:inline-flex">
              <CalendarDays className="size-3.25 shrink-0" aria-hidden="true" />
              <span>
                Csatlakozott: <span className="whitespace-nowrap">{joined}</span>
              </span>
            </Pill>
          </>
        )}
      </div>

      <SkinFigure name={name} />

      <StreakPanel
        streak={streak}
        text={streakText}
        asOf={asOf}
        className="content-in basis-full rounded-xl border border-line bg-background/82 p-4 backdrop-blur-sm max-[359px]:p-3 @max-[10.5rem]:px-2 xl:shrink-0 xl:basis-96"
      />
    </Panel>
  )
}
