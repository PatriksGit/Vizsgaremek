import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faApple, faGooglePlay } from '@fortawesome/free-brands-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { ExternalLink } from '@/components/app/ExternalLink'
import { focusRing } from '@/components/app/interactive'
import { cn } from '@/lib/utils'

import { AUTHENTICATOR_APPS } from './authenticatorApps'
import { StepHeading } from './TwoFactorStepper'

function StoreLink({ href, icon, label, appName }: { href: string; icon: IconDefinition; label: string; appName: string }) {
  return (
    <ExternalLink
      href={href}
      className={cn(
        'flex h-9 items-center justify-center gap-1.5 rounded-full border border-line text-xs font-bold text-soft transition-colors hover:border-primary/50 hover:text-foreground max-md:h-11',
        focusRing,
      )}
    >
      <FontAwesomeIcon icon={icon} aria-hidden="true" className="size-3.5" />
      <span className="sr-only">{appName} letöltése: </span>
      {label}
    </ExternalLink>
  )
}

/** Step 1: the apps, each with its official App Store and Google Play listing. */
export function TwoFactorAppsStep() {
  return (
    <div className="flex flex-col gap-5">
      <StepHeading description="Bármelyik ingyenes hitelesítő app jó. Ha már van ilyen a telefonodon, lépj tovább.">
        Telepíts egy hitelesítő alkalmazást
      </StepHeading>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {AUTHENTICATOR_APPS.map((app) => (
          <li key={app.name} className="flex flex-col gap-4 rounded-2xl border border-line bg-sunken p-4">
            <span className="flex items-center gap-3 sm:flex-col sm:items-start">
              <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-xl bg-raised text-foreground">
                <FontAwesomeIcon icon={app.icon} className="size-5" />
              </span>
              <span className="min-w-0 text-[0.9375rem] leading-snug font-bold wrap-anywhere text-foreground">{app.name}</span>
            </span>
            <span className="mt-auto flex flex-wrap gap-2 *:flex-1">
              <StoreLink href={app.ios} icon={faApple} label="iPhone" appName={app.name} />
              <StoreLink href={app.android} icon={faGooglePlay} label="Android" appName={app.name} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
