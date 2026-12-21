import { faChevronRight } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link } from 'react-router'

import { IconBadge } from '@/components/app/IconBadge'
import { PageTitle } from '@/components/app/PageTitle'
import { panelLook } from '@/components/app/Panel'
import { blurAfterPointerClick } from '@/lib/focus'
import { enterAfter, staggerDelay } from '@/lib/motion'
import { cn } from '@/lib/utils'

import type { NavGroupItem } from './nav'

/**
 * The landing page of a menu group (Rúnák): its pages as cards. Only the
 * phone tab bar leads here, since it has no groups; the rail opens a panel.
 */
export function SectionPage({ item }: { item: NavGroupItem }) {
  return (
    <section className="mx-auto flex w-full max-w-220 flex-col gap-5 lg:mt-6">
      <PageTitle>{item.label}</PageTitle>

      {/* grid-cols-1 (minmax(0,1fr)) and a container per card: with large browser text a card was wider than the phone, and a
          narrow card puts its text under the badge instead of squeezing it between the badge and the arrow. */}
      <ul className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2">
        {item.children.map((child, index) => (
          <li key={child.label} className="content-in @container" style={enterAfter(200 + staggerDelay(index, 70))}>
            <Link
              to={child.to}
              onClick={blurAfterPointerClick}
              className={cn(
                panelLook,
                'group flex h-full items-center gap-4 transition-colors hover:border-primary/30 active:bg-sunken md:gap-5 md:px-7 md:py-9',
                '@max-[17rem]:flex-wrap',
                'outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
              )}
            >
              <IconBadge icon={child.icon} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 @max-[17rem]:order-last @max-[17rem]:basis-full">
                <h2 className="font-heading text-xl font-bold text-foreground md:text-2xl">{child.label}</h2>
                {/* Balanced: the global text-wrap: pretty alone left a lone last word (review 2026-11-24 VI-8). */}
                {child.description && <span className="text-sm text-balance text-muted-foreground">{child.description}</span>}
              </div>
              <FontAwesomeIcon
                icon={faChevronRight}
                className="size-3.5 text-muted-foreground transition-colors group-hover:text-primary @max-[17rem]:ms-auto"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
