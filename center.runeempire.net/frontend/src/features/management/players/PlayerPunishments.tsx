import { faArrowDown } from '@fortawesome/free-solid-svg-icons'

import { focusRing } from '@/components/app/interactive'
import { NoData } from '@/components/app/NoData'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Card, StatTile } from '@/features/management/shared/cards'
import { IconLink } from '@/features/management/shared/controls'
import { tableClass, tdClass, thClass } from '@/features/management/shared/look'
import { ScrollX } from '@/features/management/shared/ScrollX'
import { Tag } from '@/features/management/shared/Tag'
import { useCompactList } from '@/features/management/shared/useCompactList'
import { dayAndTime } from '@/lib/budapest'
import { prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'

import type { PlayerPunishment } from './playersApi'

const KIND_LABEL: Record<string, string> = { ban: 'Kitiltás', mute: 'Némítás' }

/** A kind a later backend sends (a warning, a kick) is labelled with its own name, like the Napló's unknown kinds. */
const kindLabel = (kind: string) => KIND_LABEL[kind] ?? kind

/** LiteBans writes this name for a punishment given from the console: no player, so no head. */
const CONSOLE = 'Konzol'

/** The Büntetések card's id: the tile's link points at it. */
const SECTION_ID = 'buntetesek'

/**
 * "Büntetések" (the tile): how many bans and mutes the player ever got, and how many are in force ("1 aktív"), with a
 * link down to the card; none -> "Nincs"; null (LiteBans unreadable) -> the dash.
 * The link does not navigate (like the skip link: a fragment would add a history entry): it scrolls the card into view
 * and focuses it.
 */
export function PunishmentsTile({ punishments }: { punishments: PlayerPunishment[] | null }) {
  const count = punishments?.length ?? 0
  return (
    <StatTile
      label="Büntetések"
      aside={count > 0 && `${punishments?.filter((punishment) => punishment.active).length} aktív`}
      action={count > 0 && <SectionLink />}
    >
      {punishments === null ? <NoData /> : count || <span className="text-soft">Nincs</span>}
    </StatTile>
  )
}

/** The tile's arrow down to the Büntetések card. */
function SectionLink() {
  return (
    <IconLink
      icon={faArrowDown}
      size="sm"
      label="Büntetések megnyitása"
      to={`#${SECTION_ID}`}
      onClick={(event) => {
        event.preventDefault()
        const section = document.getElementById(SECTION_ID)
        section?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
        section?.focus({ preventScroll: true })
      }}
    />
  )
}

/** An in-force punishment is the red "Aktív", an ended one the neutral "Lejárt". */
function StateTag({ active }: { active: boolean }) {
  return active ? <Tag tone="danger">Aktív</Tag> : <Tag tone="neutral">Lejárt</Tag>
}

/** A punishment's day and time, its end "Végleges" when it has none. */
const issuedAt = (punishment: PlayerPunishment) => dayAndTime(punishment.issued_at)
const until = (punishment: PlayerPunishment) => (punishment.until ? dayAndTime(punishment.until) : 'Végleges')

/** Each punishment its own key: two of one kind issued in the same second stay apart. */
const keyOf = (punishment: PlayerPunishment, index: number) => `${punishment.kind}-${punishment.issued_at}-${index}`

const COLUMNS = ['Típus', 'Indok', 'Kiosztotta', 'Időpont', 'Lejárat', 'Állapot']

/**
 * Büntetések (artboard AdatlapAktiv), across the full width and only when the player has any: a table from lg; below
 * lg, where no artboard draws it, one stacked row per punishment.
 * One tree at a time (useCompactList: the stacked rows below lg too), never both.
 */
export function PunishmentsCard({ punishments }: { punishments: PlayerPunishment[] }) {
  const compact = useCompactList()
  return (
    // The scroll margin keeps the tile link's target clear of the phone's sticky bar (4rem + its border).
    <Card title="Büntetések" id={SECTION_ID} tabIndex={-1} className={cn(focusRing, 'max-md:scroll-mt-20')}>
      {compact ? (
        <ul>
          {punishments.map((punishment, index) => (
            <li key={keyOf(punishment, index)} className="flex flex-col gap-1 border-t border-border px-5 py-3.5">
              <span className="flex flex-wrap items-center gap-2">
                <b className="font-bold text-foreground">{kindLabel(punishment.kind)}</b>
                <StateTag active={punishment.active} />
              </span>
              <span className="wrap-anywhere text-soft">{punishment.reason}</span>
              <span className="text-[13px] wrap-anywhere text-muted-foreground">
                Kiosztotta: {punishment.issued_by} · <span className="whitespace-nowrap">{issuedAt(punishment)}</span> –{' '}
                <span className="whitespace-nowrap">{until(punishment)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <ScrollX>
          <table className={cn(tableClass, 'min-w-170')}>
            <thead>
              <tr className="border-t border-border">
                {COLUMNS.map((column) => (
                  <th key={column} scope="col" className={thClass}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {punishments.map((punishment, index) => (
                <tr key={keyOf(punishment, index)}>
                  <td className={cn(tdClass, 'font-bold text-foreground')}>{kindLabel(punishment.kind)}</td>
                  <td className={cn(tdClass, 'wrap-anywhere')}>{punishment.reason}</td>
                  <td className={tdClass}>
                    <span className="flex min-w-0 items-center gap-2">
                      {punishment.issued_by !== CONSOLE && (
                        <PlayerHead name={punishment.issued_by} className="size-5.5 shrink-0 rounded-lg" />
                      )}
                      <span className="min-w-24 font-semibold wrap-anywhere text-foreground">{punishment.issued_by}</span>
                    </span>
                  </td>
                  <td className={cn(tdClass, 'whitespace-nowrap tabular-nums')}>{issuedAt(punishment)}</td>
                  <td className={cn(tdClass, 'whitespace-nowrap tabular-nums')}>{until(punishment)}</td>
                  <td className={tdClass}>
                    <StateTag active={punishment.active} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollX>
      )}
    </Card>
  )
}
