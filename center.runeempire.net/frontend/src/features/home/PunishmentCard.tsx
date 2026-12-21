import { faGavel } from '@fortawesome/free-solid-svg-icons'
import { useRef, useState } from 'react'

import { FitLine } from '@/components/app/FitLine'
import { focusRing } from '@/components/app/interactive'
import { popupLook } from '@/components/app/Panel'
import { Pill } from '@/components/app/Pill'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { budapestDayAndTime, dateOrDash, shortDate } from '@/lib/budapest'
import { NO_DATA } from '@/lib/noData'
import { cn } from '@/lib/utils'

import type { MyStats } from './api'
import { StatCard } from './StatCard'

/** The player's strongest active punishment, as the stats send it. */
export type Punishment = NonNullable<MyStats['punishment']>

const KIND = {
  mute: { text: 'text-warn', pill: 'bg-warn/12 text-warn', title: 'Némítás', sr: 'Némítva eddig' },
  ban: { text: 'text-danger', pill: 'bg-danger/12 text-danger', title: 'Kitiltás', sr: 'Kitiltva eddig' },
  lock: { text: 'text-lock', pill: '', title: 'Zárolás', sr: 'A fiók zárolva' },
} satisfies Record<Punishment['kind'], { text: string; pill: string; title: string; sr: string }>

/** A kind a later backend sends (a LiteBans warning) reads as a plain punishment, never a crash. */
const OTHER = { text: 'text-danger', pill: 'bg-danger/12 text-danger', title: 'Büntetés', sr: 'Büntetve eddig' }
const lookOf = (kind: string) => KIND[kind as Punishment['kind']] ?? OTHER

type PunishmentCardProps = {
  /** undefined while it loads (a skeleton), null when the player has none. */
  punishment?: Punishment | null
  /** The punishments could not be loaded: a dash. */
  unavailable?: boolean
  /** "Büntetésed" on the overview, "Büntetése" on another player's profile (wording.ts). */
  label: string
  /** See StatCard. */
  delay?: number
}

/**
 * The punishment tile: "Nincsen" in green, or the end date of a mute (yellow) or ban (red) with what it is under it (a colour
 * alone told nobody), or "Zárolva" with a red edge.
 */
export function PunishmentCard({ punishment, unavailable = false, label, delay }: PunishmentCardProps) {
  const given = unavailable ? null : punishment

  return (
    <StatCard
      label={label}
      icon={faGavel}
      delay={delay}
      className={cn(given?.kind === 'lock' && 'border-lock/55')}
      // The details' button fits its own line: inside the card's FitLine the zoom shrank its 44 px tap height too (UX-K5).
      fit={!given}
      value={unavailable ? null : given === null ? <span className="text-ok">Nincsen</span> : given && <PunishmentDetails punishment={given} />}
    >
      {given && given.kind !== 'lock' && (
        // For the eye only: the value's own sr-only words say it to a screen reader.
        <Pill aria-hidden="true" className={cn('min-h-6.5 self-start py-1', lookOf(given.kind).pill)}>
          {given.until ? `${lookOf(given.kind).title} vége` : lookOf(given.kind).title}
        </Pill>
      )}
    </StatCard>
  )
}

/** The card's value, a button: hovering, focusing or tapping it shows when the punishment was given, by whom and why. */
function PunishmentDetails({ punishment }: { punishment: Punishment }) {
  const look = lookOf(punishment.kind)
  // Controlled, so a tap opens the details too: Base UI's preview card opens only on a mouse hover or a
  // keyboard focus, which a phone never sends (review 2026-11-17, UI-N1).
  // Open for ONE punishment: a refresh that brings another leaves the new one closed.
  const shownKey = `${punishment.kind} ${punishment.issued_at}`
  const [openFor, setOpenFor] = useState<string | null>(null)
  const open = openFor === shownKey
  const setOpen = (next: boolean) => setOpenFor(next ? shownKey : null)
  // The pointer of the press that ends in the click; null for a click without one (Enter, Space).
  const pressedWith = useRef<string | null>(null)

  return (
    <HoverCard open={open} onOpenChange={setOpen}>
      <HoverCardTrigger
        delay={100}
        render={
          <button
            type="button"
            onPointerDown={(event) => {
              pressedWith.current = event.pointerType
            }}
            // A tap toggles the details; a mouse click keeps the card its hover opened, and a key opens it.
            onClick={(event) => {
              // The click's own pointer type where the browser gives one ('' for a key), else the press's.
              const pointer = (event.nativeEvent as Partial<PointerEvent>).pointerType || pressedWith.current
              const tap = pointer === 'touch' || pointer === 'pen'
              pressedWith.current = null
              setOpen(tap ? !open : true)
            }}
            // Hugs the text, at most the column's width: only the text inside shrinks, never the 44 px below md.
            // A block from md (w-fit), so the value's line has no strut of its own and sits where it did before.
            className={cn(
              'inline-flex max-w-full cursor-help items-center rounded-sm max-md:-my-3 max-md:min-h-11 md:flex md:w-fit',
              focusRing,
            )}
          />
        }
      >
        <FitLine>
          <span
            className={cn(
              'leading-none font-extrabold whitespace-nowrap',
              look.text,
              punishment.kind === 'lock' ? 'text-2xl md:text-3xl' : 'text-xl md:text-2xl',
            )}
          >
            {punishment.kind === 'lock' ? 'Zárolva' : punishment.until ? shortDate(punishment.until) : 'Végleges'}
          </span>
          {/* A permanent mute or ban has no end to read "eddig" with: its kind instead ("Végleges (Kitiltás)"). */}
          <span className="sr-only"> ({punishment.kind !== 'lock' && !punishment.until ? look.title : look.sr})</span>
        </FitLine>
      </HoverCardTrigger>
      <HoverCardContent side="top" align="start" className={cn('flex max-h-(--available-height) w-72 flex-col gap-2 overflow-y-auto rounded-[10px] px-3.5 py-3 ring-0', popupLook)}>
        <span className={cn('text-[0.8125rem] font-extrabold', look.text)}>{look.title}</span>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
          <dt className="text-faint">Kapta</dt>
          {/* On the Budapest clock like its end day and the game (H4). */}
          <dd className="text-foreground">{dateOrDash(punishment.issued_at, budapestDayAndTime)}</dd>
          <dt className="text-faint">Kiosztotta</dt>
          <dd className="wrap-anywhere text-foreground">{punishment.issued_by}</dd>
          <dt className="text-faint">Indok</dt>
          <dd className="wrap-anywhere text-foreground">{punishment.reason || NO_DATA}</dd>
        </dl>
      </HoverCardContent>
    </HoverCard>
  )
}
