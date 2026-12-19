import type { ComponentProps } from 'react'

import { Pill } from '@/components/app/Pill'
import { cn } from '@/lib/utils'

export type TagTone = 'neutral' | 'gold' | 'ok' | 'danger'

const TONES: Record<TagTone, string> = {
  neutral: 'border-line bg-raised text-soft',
  gold: 'border-primary/30 bg-primary/10 text-primary',
  ok: 'border-ok/30 bg-ok/12 text-ok',
  danger: 'border-danger/30 bg-danger/10 text-danger',
}

/**
 * The canvas's bordered 24 px label (Pill stays the one small label underneath). ok: "Online", the "-13%" badge;
 * danger: "Zárolva", an in-force punishment's "Aktív"; neutral: "Offline", "Lejárt", counts, the staff-log kinds;
 * gold: "E-mail csere", a season date. A rank ("Manager", "Admin+") is a RankTag. Without a tone the caller colours it
 * (the edge stays transparent unless the caller sets one).
 */
export function Tag({ tone, className, ...props }: ComponentProps<'span'> & { tone?: TagTone }) {
  return (
    <Pill
      className={cn(
        'min-h-6 rounded-[7px] border border-transparent px-2.25 whitespace-nowrap',
        tone && TONES[tone],
        className,
      )}
      {...props}
    />
  )
}

const DOT_TONES = { ok: 'bg-ok', off: 'bg-faint' } as const

/** A status dot: online / on, or off. Decoration: the text beside it says the same. */
export function Dot({ tone }: { tone: keyof typeof DOT_TONES }) {
  return <span aria-hidden="true" className={cn('inline-block size-2 shrink-0 rounded-full', DOT_TONES[tone])} />
}
