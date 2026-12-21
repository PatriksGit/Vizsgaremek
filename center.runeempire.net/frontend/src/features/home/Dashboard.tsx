import { faClock, faCoins, faHatWizard } from '@fortawesome/free-solid-svg-icons'
import { Clock } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import { Pill } from '@/components/app/Pill'
import { rankColor } from '@/components/app/rankColor'
import type { ProfileBack } from '@/features/players/links'

import { countFormat, shortDate } from '@/lib/budapest'
import type { Answered } from '@/lib/resource'
import { cn } from '@/lib/utils'

import { type Friend, type MyStats, shownData, type StatPart, statPart } from './api'
import { DiscordCard } from './DiscordCard'
import { FriendsCard } from './FriendsCard'
import { HeroCard } from './HeroCard'
import { playedMinutes } from './playtime'
import { PlaytimeCard } from './PlaytimeCard'
import { PunishmentCard } from './PunishmentCard'
import { StatCard } from './StatCard'
import type { DashboardWording } from './wording'

/** Hours with at most one decimal ("2,5"). */
const hoursFormat = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 1 })

/** The part of a query result the dashboard reads. */
type Loaded<T> = { data?: T; isFetched: boolean }

type DashboardProps = {
  wording: DashboardWording
  name?: string
  registeredAt?: string | null
  stats: Loaded<Answered<MyStats>>
  friends: Loaded<Friend[]>
  /** Where a friend's profile, opened from this page, leads back to. */
  friendBack: ProfileBack
  /** Shown under the hero, such as how to join for a new player. */
  children?: ReactNode
}

/**
 * One player's dashboard, top to bottom: the hero with the streak, four
 * numbers, this week's playtime beside the Discord, then the friends. The
 * overview shows the logged-in player's, a profile another player's; until
 * the numbers answer, skeletons.
 */
export function Dashboard({ wording, name, registeredAt, stats: statsQuery, friends: friendsQuery, friendBack, children }: DashboardProps) {
  const stats = shownData(statsQuery)
  /** The server's moment of the numbers: their week and today are that moment's, also when a later refresh fails. */
  const asOf = stats ? new Date(stats.answeredAt) : new Date()
  const shown = <T,>(part: StatPart, value: (loaded: MyStats) => T | null) => statPart(stats, part, value)

  return (
    <div className="flex flex-col gap-3.5 md:gap-5">
      <HeroCard
        label={wording.heroLabel}
        greeting={wording.greeting}
        name={name}
        registeredAt={registeredAt}
        streak={shown('streak', (loaded) => loaded.streak)}
        streakText={wording.streak}
        asOf={asOf}
      />

      {children}

      {/* Two by two or all four in a row, by the room beside the rail: never three and one alone under them. */}
      <div className="@container">
        <ul aria-label="Statisztikák" className="grid grid-cols-1 gap-2.5 @min-[28rem]:grid-cols-2 @min-[54rem]:grid-cols-4 md:gap-5">
          <StatCard
            label={wording.runes}
            icon={faCoins}
            value={shown('runes', (loaded) => (loaded.runes === null ? null : <Runes runes={loaded.runes} />))}
            unit="rúna"
            delay={560}
          />
          <StatCard
            label={wording.playtime}
            icon={faClock}
            value={shown('playtime', (loaded) => loaded.playtime && hoursFormat.format(loaded.playtime.total_seconds / 3600))}
            unit="óra"
            delay={620}
          />
          <StatCard
            label={wording.rank}
            icon={faHatWizard}
            value={shown('rank', (loaded) =>
              loaded.rank ? <span style={rankColor(loaded.rank.color)}>{loaded.rank.name}</span> : null,
            )}
            delay={680}
          >
            {stats?.rank?.expires_at && (
              // Like the "Csatlakozott" pill (V1): it may grow and break once, only between the label and the date.
              <Pill tone="gold" className="min-h-6.5 self-start py-1">
                <Clock className="size-3.25 shrink-0" aria-hidden="true" />
                <span>
                  Lejár: <span className="whitespace-nowrap">{shortDate(stats.rank.expires_at)}</span>
                </span>
              </Pill>
            )}
          </StatCard>
          <PunishmentCard
            label={wording.punishment}
            punishment={stats?.punishment}
            unavailable={stats === null || stats?.unavailable.includes('punishment')}
            delay={740}
          />
        </ul>
      </div>

      <div className="flex flex-wrap gap-3.5 md:gap-5">
        <PlaytimeCard
          asOf={asOf}
          emptyText={wording.noPlaytime}
          week={shown('playtime', (loaded) => loaded.playtime?.week.map(playedMinutes) ?? null)}
          className="min-w-0 flex-[2_1_480px]"
        />
        <DiscordCard className="flex-[1_1_320px]" />
      </div>

      <FriendsCard
        title={wording.friends}
        emptyText={wording.noFriends}
        back={friendBack}
        friends={shownData(friendsQuery)}
      />
    </div>
  )
}

/** The runes; a change a refresh brings (spent or got in game) lights up gold for a moment, like the Egyenleged bar. */
function Runes({ runes }: { runes: number }) {
  const [last, setLast] = useState({ runes, changed: false })
  if (last.runes !== runes) setLast({ runes, changed: true })

  // Keyed by the number, so every change lights it again; a colour, no movement, so it stays under reduced motion.
  return (
    <span key={runes} className={cn(last.changed && 'balance-changed')}>
      {countFormat.format(runes)}
    </span>
  )
}
