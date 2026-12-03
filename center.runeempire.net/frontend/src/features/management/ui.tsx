import type { ComponentProps, ReactNode } from 'react'

import { Pill } from '@/components/app/Pill'
import { rankColor } from '@/components/app/rankColor'
import { site } from '@/config/site'
import { MANAGEMENT_NAV } from '@/features/app/nav'
import { cn } from '@/lib/utils'

/** The Management canvas's shared parts (owner, 2026-12-01), in the site's tokens. Components only: no hooks here. */

/** A card: a section with an optional serif title; the rows or the content go below it. */
export function Card({ title, children, className }: { title?: string; children?: ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0 rounded-xl border border-border bg-card', className)}>
      {title && <h2 className="px-5 py-4.5 font-heading text-xl text-foreground">{title}</h2>}
      {children}
    </section>
  )
}

/** One row of a card, with the hairline above it. */
export function CardRow({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center gap-3.5 border-t border-border px-5 py-3.25', className)} {...props} />
}

/** A small label with the canvas's squarer corners; Pill stays the one small label. */
export function Tag({ className, ...props }: ComponentProps<typeof Pill>) {
  return <Pill className={cn('rounded-md px-2.5 py-0.5', className)} {...props} />
}

/**
 * A rank as a label: its own colour on a 14% tint of it (like a friend's rank label); without a colour the quiet
 * neutral. The players table and the player page's header.
 */
export function RankTag({ rank }: { rank: { name: string; color: string | null } }) {
  const tint = rank.color ? { ...rankColor(rank.color), backgroundColor: `color-mix(in srgb, ${rank.color} 14%, transparent)` } : undefined
  return (
    <Tag tone={tint ? undefined : 'neutral'} style={tint}>
      {rank.name}
    </Tag>
  )
}

const DOT_TONES = { ok: 'bg-ok', off: 'bg-faint', lock: 'bg-lock' } as const

/** A status dot: online / on, off, locked. Decoration: the text beside it says the same. */
export function Dot({ tone }: { tone: keyof typeof DOT_TONES }) {
  return <span aria-hidden="true" className={cn('inline-block size-2 shrink-0 rounded-full', DOT_TONES[tone])} />
}

/** The page's <title> ("<page> | Management | RuneEmpire") and its sr-only h1; the visible heading is the cards'. */
export function PageTitle({ title }: { title: string }) {
  return (
    <>
      <title>{`${title} | ${MANAGEMENT_NAV.label} | ${site.name}`}</title>
      <h1 className="sr-only">{title}</h1>
    </>
  )
}
