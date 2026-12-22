import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { ExternalLink } from '@/components/app/ExternalLink'
import { focusRing } from '@/components/app/interactive'
import { SiteLink } from '@/components/app/SiteLink'
import { Logo } from '@/components/Logo'
import { site } from '@/config/site'
import { cn } from '@/lib/utils'

/** The guest pages' footer. `keepsPage`: its links to our own pages open in a new tab (under a form being filled in). */
export function SiteFooter({ keepsPage = false }: { keepsPage?: boolean }) {
  return (
    // A container: with large browser text a phone has room for one column only (under 15.5rem), not two side by side;
    // wrap-anywhere: a word still too wide breaks rather than pushing the page sideways.
    <footer className="@container border-t border-border bg-bedrock text-sm wrap-anywhere text-muted-foreground">
      <div className="mx-auto grid max-w-300 grid-cols-2 gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.6fr_1fr_1fr] @max-[15.5rem]:grid-cols-1">
        <div className="col-span-2 flex max-w-xs flex-col gap-5 md:col-span-1 @max-[15.5rem]:col-span-1">
          <Logo />
          <p className="leading-relaxed">{site.tagline}</p>
          <ul className="flex flex-wrap gap-2">
            {site.socialLinks.map((link) => (
              <li key={link.label}>
                <ExternalLink
                  href={link.href}
                  className={cn(
                    'grid size-10 place-items-center rounded-lg border border-white/10 bg-white/3 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary max-md:size-11',
                    focusRing,
                  )}
                >
                  <FontAwesomeIcon icon={link.icon} className="size-4" aria-hidden="true" />
                  <span className="sr-only">{link.label}</span>
                </ExternalLink>
              </li>
            ))}
          </ul>
        </div>

        {site.footerLinks.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="mb-4 font-medium text-foreground">{column.title}</h2>
            <ul className="flex flex-col gap-1 max-md:gap-0">
              {column.links.map((link) => (
                <li key={link.label}>
                  <SiteLink
                    href={link.href}
                    newTab={keepsPage}
                    className={cn(
                      'group inline-flex items-center gap-2.5 rounded-sm py-2 transition-colors hover:text-foreground max-md:min-h-11',
                      focusRing,
                    )}
                  >
                    <FontAwesomeIcon
                      icon={link.icon}
                      className="size-3.5 text-muted-foreground/60 transition-colors group-hover:text-primary"
                      aria-hidden="true"
                    />
                    {link.label}
                  </SiteLink>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-300 flex-col gap-2 px-4 py-6 text-xs sm:px-6 md:flex-row md:justify-between md:gap-8">
          {/* shrink-0: at 768 px the long notice beside it squeezed "© 2026 RuneEmpire" onto two lines. */}
          <p className="shrink-0">© {new Date().getFullYear()} {site.serverName}</p>
          <p className="max-w-xl text-balance md:text-right">{site.minecraftNotice}</p>
        </div>
      </div>
    </footer>
  )
}
