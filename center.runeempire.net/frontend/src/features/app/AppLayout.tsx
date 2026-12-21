import { Link, Outlet } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { SkipLink } from '@/components/app/SkipLink'
import { PAGES } from '@/config/nav'
import { site } from '@/config/site'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import { AppFooter } from './AppFooter'
import { AppRail } from './AppRail'
import { MobileTabBar } from './MobileTabBar'
import { useArrival } from './useArrival'

/**
 * The frame of every logged-in page. Wide screens: the icon rail on the left,
 * the page beside it. Phones: a slim bar with the logo on top and the tab bar
 * at the bottom. The footer closes every page.
 */
export function AppLayout() {
  const { quiet, again } = useArrival()

  return (
    <div data-quiet={quiet || undefined} data-again={again || undefined} className="flex min-h-svh w-full">
      <SkipLink />

      <AppRail />

      <main
        id="tartalom"
        tabIndex={-1}
        className="relative flex w-full min-w-0 flex-1 flex-col bg-background outline-none"
      >
        <MobileTopBar />
        <div className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-5 px-4 pt-4 pb-6 md:px-8 md:pt-7">
          <Outlet />
          <AppFooter />
        </div>
        {/*
         * Phones: room under the footer exactly as tall as the tab bar (its 1 px border, pt-2 + h-13 = 3.75rem and
         * pb max(1rem, inset)), so it never covers the last line and leaves no extra gap.
         */}
        <div aria-hidden="true" className="h-[calc(3.75rem+1px+max(1rem,env(safe-area-inset-bottom)))] md:hidden" />
      </main>

      <MobileTabBar />
    </div>
  )
}

/** Phones: the logo and the name, leading to the overview. */
function MobileTopBar() {
  return (
    // index.css: a control in it reached with Tab does not scroll the page (scroll-margin).
    <header data-top-bar className="sticky top-0 z-30 flex h-15 items-center border-b border-border bg-sidebar px-4 md:hidden">
      <Link
        to={PAGES.home}
        onClick={blurAfterPointerClick}
        className={cn('flex min-h-11 items-center gap-2.5 rounded-lg', focusRing)}
      >
        <img src={site.logoUrl} alt="" width={34} height={34} className="size-8.5 object-contain" />
        {/* Never wider than the phone: with large browser text the name ran off the right edge (like the guest Logo). */}
        <span className="font-heading text-[min(1.125rem,8vw)] leading-7 font-bold text-foreground">{site.serverName}</span>
      </Link>
    </header>
  )
}
