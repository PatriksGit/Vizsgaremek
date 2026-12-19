import { faArrowDown } from '@fortawesome/free-solid-svg-icons'

import { focusRing } from '@/components/app/interactive'
import { NoData } from '@/components/app/NoData'
import { PlayerHead } from '@/components/app/PlayerHead'
import { budapestDayAndTime, dateOrDash } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import { tableClass, tdClass, thClass } from './look'
import type { PlayerPunishment } from './playersApi'
import { ScrollX } from './ScrollX'
import { Card, IconLink, StatTile, Tag } from './ui'
import { useCompactList } from './useCompactList'

const KIND_LABEL = { ban: 'Kitiltás', mute: 'Némítás' } as const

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
  if (punishments === null) {
    return (
      <StatTile size="sm" label="Büntetések">
        <NoData />
      </StatTile>
    )
  }
  if (punishments.length === 0) {
    return (
      <StatTile size="sm" label="Büntetések">
        <span className="text-soft">Nincs</span>
      </StatTile>
    )
  }
  const active = punishments.filter((punishment) => punishment.active).length
  return (
    <StatTile
      size="sm"
      label="Büntetések"
      aside={`${active} aktív`}
      action={
        <IconLink
          icon={faArrowDown}
          size="sm"
          label="Büntetések megnyitása"
          className="-my-1"
          to={`#${SECTION_ID}`}
          onClick={(event) => {
            event.preventDefault()
            const section = document.getElementById(SECTION_ID)
            const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
            section?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' })
            section?.focus({ preventScroll: true })
          }}
        />
      }
    >
      {punishments.length}
    </StatTile>
  )
}

/** An in-force punishment is the red "Aktív", an ended one the neutral "Lejárt". */
function StateTag({ active }: { active: boolean }) {
  return active ? <Tag tone="danger">Aktív</Tag> : <Tag tone="neutral">Lejárt</Tag>
}

/** A punishment's day and time, its end "Végleges" when it has none. */
const issuedAt = (punishment: PlayerPunishment) => dateOrDash(punishment.issued_at, budapestDayAndTime)
const until = (punishment: PlayerPunishment) => (punishment.until ? dateOrDash(punishment.until, budapestDayAndTime) : 'Végleges')

/** Each punishment its own key: two of one kind issued in the same second stay apart. */
const keyOf = (punishment: PlayerPunishment, index: number) => `${punishment.kind}-${punishment.issued_at}-${index}`

const COLUMNS = ['Típus', 'Indok', 'Kiosztotta', 'Időpont', 'Lejárat', 'Állapot']

/**
 * Büntetések (artboard AdatlapAktiv), across the full width and only when the player has any: a table from lg; below
 * lg, where no artboard draws it, one stacked row per punishment.
 * One tree at a time (useCompactList: the stacked rows below lg too), never both.
 */
export function PunishmentsCard({ punishments }: { punishments: PlayerPunishment[] }) {
  const phone = useCompactList()
  return (
    // The scroll margin keeps the tile link's target clear of the phone's sticky bar (4rem + its border).
    <Card title="Büntetések" id={SECTION_ID} tabIndex={-1} className={cn(focusRing, 'max-md:scroll-mt-20')}>
      {phone ? (
        <ul>
          {punishments.map((punishment, index) => (
            <li key={keyOf(punishment, index)} className="flex flex-col gap-1 border-t border-border px-5 py-3.5">
              <span className="flex flex-wrap items-center gap-2">
                <b className="font-bold text-foreground">{KIND_LABEL[punishment.kind]}</b>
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
                  <td className={cn(tdClass, 'font-bold text-foreground')}>{KIND_LABEL[punishment.kind]}</td>
                  <td className={cn(tdClass, 'wrap-anywhere')}>{punishment.reason}</td>
                  <td className={tdClass}>
                    <span className="flex min-w-0 items-center gap-2">
                      {punishment.issued_by !== CONSOLE && (
                        <PlayerHead name={punishment.issued_by} className="size-5.5 shrink-0 rounded-lg" />
                      )}
                      <span className="font-semibold wrap-anywhere text-foreground">{punishment.issued_by}</span>
                    </span>
                  </td>
                  <td className={cn(tdClass, 'tabular-nums')}>{issuedAt(punishment)}</td>
                  <td className={cn(tdClass, 'tabular-nums')}>{until(punishment)}</td>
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
