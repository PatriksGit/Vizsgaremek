import { faDiscord } from '@fortawesome/free-brands-svg-icons'
import { faGamepad } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { ExternalLink } from '@/components/app/ExternalLink'
import { IconBadge } from '@/components/app/IconBadge'
import { CardTitle, Panel } from '@/components/app/Panel'
import { buttonVariants } from '@/components/ui/button'
import { site } from '@/config/site'
import { enterAfter } from '@/lib/motion'
import { cn } from '@/lib/utils'

/**
 * How a new player gets into the game: the same name in Minecraft, and the
 * same password typed into the server's /login. The card ends on the Discord,
 * where the news are.
 */
export function JoinCard() {
  return (
    // A container: with large browser text on a phone the text goes under the icon, and the command and the button may break,
    // instead of widening the page.
    <Panel
      as="section"
      aria-labelledby="join-title"
      className="content-in @container flex flex-col gap-4 max-md:p-5 lg:flex-row lg:items-center lg:justify-between"
      style={enterAfter(500)}
    >
      <div className="flex items-start gap-3 @max-[12rem]:flex-col">
        <IconBadge icon={faGamepad} />
        <div className="min-w-0">
          <CardTitle id="join-title">Így csatlakozol a szerverhez</CardTitle>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            Lépj fel a szerverre azzal a játékosnévvel, amivel itt regisztráltál, és írd be:{' '}
            <code className="@min-[16rem]:whitespace-nowrap rounded bg-raised px-1.5 py-0.5 font-mono text-foreground">/login &lt;jelszavad&gt;</code>, ugyanazzal a
            jelszóval, mint itt.
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap gap-2">
        <ExternalLink
          href={site.discordInviteUrl}
          // cn, not buttonVariants' className: only tailwind-merge lets the Discord hover beat the outline's hover:bg-muted.
          className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'h-11 max-w-full rounded-xl border-discord/40 px-4 font-extrabold hover:bg-discord/15 @max-[16rem]:h-auto @max-[16rem]:whitespace-normal @max-[12rem]:flex-wrap @max-[12rem]:px-2')}
        >
          <FontAwesomeIcon icon={faDiscord} className="text-discord" aria-hidden="true" />
          Csatlakozás a Discordhoz
        </ExternalLink>
      </div>
    </Panel>
  )
}
