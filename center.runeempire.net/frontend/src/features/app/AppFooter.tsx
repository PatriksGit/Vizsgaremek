import { focusRing } from '@/components/app/interactive'
import { externalLink, site } from '@/config/site'
import { cn } from '@/lib/utils'

/**
 * The logged-in pages' footer: one quiet line of the copyright and the legal and social links, and the Mojang notice.
 * Phones: the links in two even columns (legal left, social right, read down then across), the copyright under them
 * (review 2026-12-04 V-3: one wrapping row put the copyright between links and left lines of uneven length).
 */
export function AppFooter() {
  const links = [...site.legalLinks, ...site.socialLinks]

  return (
    // mt-auto: on a short page it closes the window's bottom instead of floating under the content.
    <footer className="mt-auto pt-2 text-xs text-faint">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border pt-5">
        <div className="flex flex-col gap-y-3 md:flex-row md:flex-wrap md:items-center md:gap-x-5 md:gap-y-2">
          <p className="max-md:order-last">© {new Date().getFullYear()} {site.name}</p>
          <ul className="grid grid-flow-col grid-rows-3 justify-start gap-x-10 md:flex md:flex-wrap md:items-center md:gap-x-5 md:gap-y-2">
            {links.map((link) => (
              <li key={link.label}>
                <a
                  {...externalLink(link.href)}
                  className={cn(
                    'rounded-sm text-muted-foreground transition-colors hover:text-foreground',
                    // Phones: a 44 px tall target, 8 px wider on each side; the negative margin keeps the spacing.
                    'max-md:-mx-2 max-md:inline-flex max-md:min-h-11 max-md:items-center max-md:px-2',
                    focusRing,
                  )}
                >
                  {link.label}
                  {link.href !== '#' && <span className="sr-only"> (új lapon nyílik)</span>}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <p className="max-w-105 text-balance xl:text-right">{site.minecraftNotice}</p>
      </div>
    </footer>
  )
}
