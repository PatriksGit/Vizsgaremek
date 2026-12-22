import { faDiscord } from '@fortawesome/free-brands-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { ExternalLink } from '@/components/app/ExternalLink'
import { focusRing } from '@/components/app/interactive'
import { LoadError } from '@/components/app/LoadError'
import { CardTitle, Panel } from '@/components/app/Panel'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { site } from '@/config/site'
import { countFormat } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { type DiscordMember, type DiscordWidget, shownData, useDiscordWidget } from './api'

/** How many online members the card lists before the rest become "+N további". */
const MEMBERS_SHOWN = 5

/** The dot on a member's picture, in Discord's own meaning. */
const STATUS: Record<string, { dot: string; label: string }> = {
  online: { dot: 'bg-ok', label: 'Online' },
  idle: { dot: 'bg-warn', label: 'Tétlen' },
  dnd: { dot: 'bg-danger', label: 'Ne zavarj' },
}

/**
 * Who is on the RuneEmpire Discord right now, drawn in the site's own style
 * from the backend's copy of the widget: the online count and the first few
 * members with their status. When the fetch fails, the player can try again.
 * The button leads to the site's own Discord address, not the widget's invite.
 */
export function DiscordCard({ className }: { className?: string }) {
  const discord = useDiscordWidget()
  const widget = shownData(discord)

  return (
    <Panel
      as="section"
      aria-labelledby="discord-title"
      className={cn('content-in flex min-w-0 flex-col gap-3 p-5 md:gap-4 md:p-6', className)}
      style={enterAfter(980)}
    >
      {/* Wraps: with large browser text the count went over "RuneEmpire közösség"; the title column's basis is its
          longest word, so the count goes to its own line only when that no longer fits beside it. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span
          aria-hidden="true"
          className="grid size-9.5 shrink-0 place-items-center rounded-[10px] bg-discord/16 text-discord-soft shadow-[inset_0_0_0_1px_rgb(255_255_255/0.07)] md:size-11 md:rounded-[12px]"
        >
          <FontAwesomeIcon icon={faDiscord} className="size-5 md:size-5.5" />
        </span>
        <span className="flex min-w-0 flex-[1_1_min-content] flex-col leading-tight">
          <CardTitle id="discord-title">Discord</CardTitle>
          <span className="text-xs text-muted-foreground">{site.serverName} közösség</span>
        </span>
        {widget ? (
          <span className="ms-auto flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
            {widget.presence_count > 0 && <span aria-hidden="true" className="ping size-2 rounded-full bg-ok" />}
            <span>
              <strong className="text-foreground">{countFormat.format(widget.presence_count)}</strong> online
            </span>
          </span>
        ) : (
          widget === undefined && <Skeleton className="h-4 w-16" />
        )}
      </div>

      {/* A failed refresh keeps showing the last good answer. */}
      {widget ? (
        <Members widget={widget} />
      ) : widget === undefined ? (
        <MembersSkeleton />
      ) : (
        <LoadError message="Most nem sikerült betölteni a Discordot." query={discord} />
      )}

      <ExternalLink
        href={site.discordInviteUrl}
        // Grows and wraps with large browser text: at a fixed height the words stood out of the button.
        className={cn(
          'mt-auto flex min-h-11 flex-wrap items-center justify-center gap-x-2 rounded-xl bg-discord px-1 py-1.5 text-center font-extrabold text-white transition-colors hover:bg-discord-hover',
          focusRing,
          'focus-visible:ring-offset-2 focus-visible:ring-offset-card',
        )}
      >
        <FontAwesomeIcon icon={faDiscord} className="size-4.5" aria-hidden="true" />
        Csatlakozás a Discordhoz
      </ExternalLink>
    </Panel>
  )
}

function Members({ widget }: { widget: DiscordWidget }) {
  const shown = widget.members.slice(0, MEMBERS_SHOWN)
  const rest = widget.presence_count - shown.length

  // "Nobody is on" only when nobody is: a widget with people online but no member list (Discord's own widget may
  // leave it out) shows just the count above, never "N online" beside "Most senki sincs fent.".
  if (shown.length === 0) {
    return widget.presence_count === 0 ? <p className="text-sm text-muted-foreground">Most senki sincs fent.</p> : null
  }

  return (
    <ul aria-label="Online tagok" className="flex flex-col gap-0.5">
      {shown.map((member, index) => {
        const status = STATUS[member.status] ?? STATUS.online
        return (
          <li key={index} className="flex min-h-10 items-center gap-3">
            <span className="relative shrink-0">
              <MemberAvatar member={member} />
              <span aria-hidden="true" className={cn('absolute -right-0.75 -bottom-0.75 size-3 rounded-full border-2 border-card', status.dot)} />
            </span>
            <span className="min-w-0 flex-1 truncate font-semibold text-foreground">{member.username}</span>
            <span className="sr-only">{status.label}</span>
          </li>
        )
      })}
      {rest > 0 && <li className="pt-1 pl-11 text-sm text-muted-foreground">+{countFormat.format(rest)} további</li>}
    </ul>
  )
}

/**
 * A member's Discord picture. Without one, or if it does not load, the Discord logo on its blue: Discord's own default, drawn
 * here, so it shows on a network that blocks Discord too. Their name is written beside it.
 */
function MemberAvatar({ member }: { member: DiscordMember }) {
  return (
    <Avatar className="bg-secondary">
      {member.avatar_url && <AvatarImage src={member.avatar_url} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback className="bg-discord text-white">
        <FontAwesomeIcon icon={faDiscord} className="size-4.5" aria-hidden="true" />
      </AvatarFallback>
    </Avatar>
  )
}

function MembersSkeleton() {
  return (
    <div className="flex flex-col gap-0.5">
      {[28, 22, 26, 20, 24].map((width, row) => (
        <div key={row} className="flex min-h-10 items-center gap-3">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="h-4" style={{ width: width * 4 }} />
        </div>
      ))}
      {/* The "+N további" line. */}
      <Skeleton className="mt-1 ml-11 h-5 w-20" />
      <span className="sr-only">A Discord betöltése…</span>
    </div>
  )
}
