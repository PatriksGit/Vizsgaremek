import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { TooltipProvider } from '@/components/ui/tooltip'
import { site } from '@/config/site'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

/**
 * The nav's gold bar: ONE for all its pages, gliding to the next open page when the address changes (2026-12-04
 * impeccable pass, owner: "csúszó arany jelző", on the player rail and the Management rail alike) -- why: the movement
 * says where you went. After every render (and on a resize) it is moved to the nav's item marked data-current, 14 px in
 * from its top and bottom, straight in the DOM: a position only, so no state and no extra render. The first placement
 * does not glide; with no open page in the nav (the bottom menu's page) or a hidden rail (phones) there is no bar.
 */
function useCurrentBar() {
  const nav = useRef<HTMLElement>(null)
  const barRef = useRef<HTMLSpanElement>(null)

  const place = useCallback(() => {
    const bar = barRef.current
    if (!bar) return
    const item = nav.current?.querySelector<HTMLElement>('[data-current]')
    bar.hidden = !item || item.offsetHeight <= 28
    if (!item || bar.hidden) return
    bar.style.height = `${item.offsetHeight - 28}px`
    bar.style.transform = `translateY(${item.offsetTop + 14}px)`
    if (!bar.classList.contains('rail-bar')) {
      // Lay the first place out before the transition is switched on, so the bar appears there instead of gliding in.
      void bar.offsetHeight
      bar.classList.add('rail-bar')
    }
  }, [])

  useLayoutEffect(place)
  useEffect(() => {
    const element = nav.current
    if (!element) return
    // A resize (a phone turned, a window widened past md) moves the items without a render.
    const observer = new ResizeObserver(place)
    observer.observe(element)
    return () => observer.disconnect()
  }, [place])

  const bar = (
    <span ref={barRef} hidden aria-hidden="true" data-rail-bar="" className="absolute top-0 left-0 w-0.75 rounded-r-sm bg-primary" />
  )
  return { nav, bar }
}

/**
 * Wide screens (from md): the menu as a narrow rail floating 12 px from the left, top and bottom, sticking while the
 * page scrolls. Icons only, each named by its label (aria-label) and showing it in a tooltip on hover and on keyboard
 * focus. The logo on top, the pages, and at the bottom, under a line, the account's menu (railItems.tsx). Phones keep their
 * own bars.
 */
export function Rail({ label, logo, children, footer }: { label: string; logo: ReactNode; children: ReactNode; footer: ReactNode }) {
  const { nav, bar } = useCurrentBar()
  return (
    <TooltipProvider>
      <aside className="sticky top-3 m-3 hidden h-[calc(100svh-24px)] w-22 shrink-0 flex-col items-center rounded-[32px] border border-border bg-card py-3.5 shadow-[0_10px_30px_rgb(0_0_0/0.45)] md:flex">
        {logo}
        {/* The rail's whole inner width and no scrollbar (one would narrow the box and push the open page's gold bar on
            the edge out of it), so the bar stays inside this box when a short window makes it scroll. */}
        <nav
          ref={nav}
          aria-label={label}
          className="no-scrollbar relative mt-2.5 flex min-h-0 w-full flex-col items-center gap-2 overflow-x-hidden [@media(max-height:30rem)]:gap-0.5 overflow-y-auto py-0.5"
        >
          {bar}
          {children}
        </nav>
        <div className="mt-auto flex w-full flex-col items-center gap-3 pt-2">
          <span aria-hidden="true" className="w-8 border-t border-line" />
          {footer}
        </div>
      </aside>
    </TooltipProvider>
  )
}

/** The logo in its 58 px circle: a link home named "RuneEmpire" on the player rail, nothing to click on the Management rail. */
export function RailLogo({ to }: { to?: string }) {
  const image = <img src={site.logoUrl} alt="" width={58} height={58} className="size-14.5 rounded-full object-contain" />

  if (to === undefined) {
    return <div className="shrink-0">{image}</div>
  }
  return (
    <Link to={to} aria-label={site.serverName} onClick={blurAfterPointerClick} className={cn('shrink-0 rounded-full', focusRing)}>
      {image}
    </Link>
  )
}
