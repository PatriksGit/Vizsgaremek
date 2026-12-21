import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link, useLocation } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { PlayerHead } from '@/components/app/PlayerHead'
import { useAccount } from '@/features/auth/queries'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import { ACCOUNT_NAV, isActive, TAB_NAV } from './nav'

const tabBase = 'flex h-full min-h-11 flex-col items-center justify-center gap-1 text-[11px] leading-none'

/** The icon's place; the open page's gold-tinted pill lies under it. */
// max-w-full: with large browser text the 3rem pill was wider than a fifth of a phone and lay over the next tab.
const pill = 'grid h-7 w-12 max-w-full place-items-center rounded-full'

/**
 * Phones: the pages along the bottom edge, in thumb reach. Rúnák leads to
 * its own page here instead of opening a group; the account tab
 * shows the player's head. Clear of the home indicator on phones that have one.
 */
export function MobileTabBar() {
  const { pathname } = useLocation()
  const { data: account } = useAccount()

  const currentIndex = TAB_NAV.findIndex((item) => isActive(item, pathname))

  return (
    <nav
      aria-label="Főmenü"
      // index.css keeps a control reached with Tab out from under it (scroll-padding).
      data-tab-bar
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-sidebar px-2 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden"
    >
      {/* The border, pt-2, h-13 and the bottom padding: AppLayout's spacer under the footer is the same height. */}
      <ul className="relative grid h-13 auto-cols-fr grid-flow-col">
        {/* One pill that glides to the open page, like the rail's gold bar; laid out as a tab, so it stays under the icons. */}
        <li
          aria-hidden="true"
          role="presentation"
          style={{ width: `${100 / TAB_NAV.length}%`, translate: `${Math.max(currentIndex, 0) * 100}%` }}
          className={cn(
            tabBase,
            'pointer-events-none absolute inset-y-0 left-0 transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none',
            currentIndex < 0 && 'opacity-0',
          )}
        >
          <span className={cn(pill, 'bg-primary/15')} />
          {'\u00a0'}
        </li>
        {TAB_NAV.map((item, index) => {
          const icon =
            item.to === ACCOUNT_NAV.to ? (
              <PlayerHead name={account?.display_name} className="size-6 rounded-[5px]" />
            ) : (
              <FontAwesomeIcon icon={item.icon} className="size-4.75" aria-hidden="true" />
            )

          const current = index === currentIndex
          return (
            <li key={item.label}>
              <Link
                to={item.to}
                onClick={blurAfterPointerClick}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  tabBase,
                  // The app's gold keyboard ring like the sidebar's rows; the faint fill stays under it (review 2026-11-24 VI-K4).
                  'relative rounded-lg transition-colors focus-visible:bg-white/6',
                  focusRing,
                  current ? 'font-extrabold text-primary' : 'font-semibold text-muted-foreground hover:text-foreground',
                )}
              >
                <span className={pill}>{icon}</span>
                {item.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
