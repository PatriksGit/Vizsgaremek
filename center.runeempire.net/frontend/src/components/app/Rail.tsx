import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { popupLook } from '@/components/app/Panel'
import { Pill } from '@/components/app/Pill'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { site } from '@/config/site'
import { isActive, isPage, type NavGroupItem, type NavLinkItem } from '@/features/app/nav'
import { useOpenOnThisPage } from '@/hooks/useOpenOnThisPage'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

/**
 * A row of a bottom menu (the account menu, the manager's menu) and of a group's panel; lit by the pointer or the arrows,
 * with the gold ring on keyboard focus -- why: the highlight alone (bg-sunken on the popover) is all but invisible.
 */
export const railMenuRow = `flex h-10 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-semibold select-none ${focusRing}`

/**
 * A rail item: a 58 px rounded square with the icon. The open page (highlight "B", owner 2026-12-03) is a soft raised
 * square with a faint inset edge and a gold icon; the 18 px corners and the rail's 32 px are not on the site's radius
 * scale (--radius 4 px).
 */
function railItem(current: boolean) {
  return cn(
    'relative grid size-14.5 shrink-0 cursor-pointer place-items-center rounded-[18px] transition-colors data-popup-open:bg-raised',
    current ? 'bg-raised text-primary inset-ring inset-ring-popup-border' : 'text-soft hover:bg-raised hover:text-foreground',
    focusRing,
  )
}

/**
 * The open page's 3 px gold bar, out on the rail's inner left edge (the item sits 14 px in from it), level with the item:
 * the bottom menu's own (the player's Beállítások). The pages in the nav share one gliding bar (useCurrentBar).
 */
function CurrentBar() {
  return <span aria-hidden="true" className="absolute top-3.5 bottom-3.5 -left-3.5 w-0.75 rounded-r-sm bg-primary" />
}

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
    if (!element || typeof ResizeObserver === 'undefined') return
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
 * focus. The logo on top, the pages, and at the bottom, under a line, the account's menu. Phones keep their own bars.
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
          className="no-scrollbar relative mt-2.5 flex min-h-0 w-full flex-col items-center gap-2 overflow-x-hidden overflow-y-auto py-0.5"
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
    <Link to={to} aria-label={site.name} onClick={blurAfterPointerClick} className={cn('shrink-0 rounded-full', focusRing)}>
      {image}
    </Link>
  )
}

/** A page of its own on the rail: its icon, named by its label, marked while it (or a page under it) is open. */
export function RailLink({ item, current }: { item: NavLinkItem; current: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            to={item.to}
            aria-label={item.label}
            aria-current={current ? 'page' : undefined}
            data-current={current || undefined}
            onClick={blurAfterPointerClick}
            className={railItem(current)}
          />
        }
      >
        <FontAwesomeIcon icon={item.icon} className="size-5.25" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>{item.label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * A group (today Rúnák): its icon opens a panel to the right on a click, Enter or Space, never on hover. The panel's
 * title is a link to the group's own page, then its pages on a thin tree line. Not modal, so a click on another rail
 * icon follows it at once; Escape or a click outside closes it and hands the focus back to the icon.
 */
export function RailGroup({ item, current }: { item: NavGroupItem; current: boolean }) {
  const { pathname } = useLocation()
  const [open, setOpen] = useOpenOnThisPage()
  const onItsPage = isPage(item.to, pathname)

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      {/* Hidden while the panel is open, or it would cover the panel's first row. */}
      <Tooltip disabled={open}>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger aria-label={item.label} data-current={current || undefined} className={railItem(current)} />
          }
        >
          <FontAwesomeIcon icon={item.icon} className="size-5.25" aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent>{item.label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        side="right"
        align="start"
        // 16 clears the rail: the item's edge is 15 px in from the rail's outer edge (14 px inset + the 1 px border).
        sideOffset={16}
        className={cn('w-auto min-w-52 rounded-[18px] p-2.5 ring-0', popupLook)}
      >
        <MenuPrimitive.LinkItem
          closeOnClick
          render={<Link to={item.to} aria-current={onItsPage ? 'page' : undefined} />}
          className={cn(
            'flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-[11px] font-bold tracking-widest uppercase select-none data-highlighted:bg-sunken data-highlighted:text-foreground',
            focusRing,
            onItsPage ? 'bg-raised text-foreground' : 'text-faint',
          )}
        >
          {item.label}
        </MenuPrimitive.LinkItem>
        {/* The tree line runs down from under the title to the middle of the last row; each row has a short tick. */}
        <div className="relative mt-0.5 flex flex-col gap-0.5 pl-5.5">
          <span aria-hidden="true" className="absolute top-0 bottom-5 left-3 border-l border-line" />
          {item.children.map((child) => (
            <GroupRow key={child.label} item={child} />
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The tick from the tree line to a row. */
const tick = 'relative before:absolute before:top-1/2 before:-left-2.5 before:w-2 before:border-t before:border-line'

/**
 * A page in a group's panel. One that is not built yet is no menu item at all, only its name with the "Hamarosan" pill,
 * as the old sidebar showed it -- why: Base UI 1.9 keeps a disabled Menu.Item focusable for the arrow keys
 * (menu/root/MenuRoot.js:403), and the arrows must never stop on a page that cannot be opened. No aria-disabled: it
 * means nothing on a span without a role (review 2026-11-24 RK-K4); the visible "Hamarosan" says it.
 */
function GroupRow({ item }: { item: NavLinkItem }) {
  const { pathname } = useLocation()

  if (item.comingSoon) {
    return (
      <span className={cn(railMenuRow, tick, 'min-h-11 cursor-not-allowed text-muted-foreground')}>
        <FontAwesomeIcon icon={item.icon} className="size-3.75 shrink-0" aria-hidden="true" />
        <span className="flex-1">{item.label}</span>
        <Pill tone="quiet" className="h-5 shrink-0 border border-transparent px-2 py-0.5 text-[11px] whitespace-nowrap">
          Hamarosan
        </Pill>
      </span>
    )
  }

  const current = isActive(item, pathname)
  return (
    <MenuPrimitive.LinkItem
      closeOnClick
      render={<Link to={item.to} aria-current={current ? 'page' : undefined} />}
      className={cn(
        railMenuRow,
        tick,
        'min-h-11 data-highlighted:bg-sunken data-highlighted:text-foreground',
        current ? 'bg-raised text-foreground' : 'text-soft',
      )}
    >
      <FontAwesomeIcon icon={item.icon} className="size-3.75 shrink-0 text-primary" aria-hidden="true" />
      {item.label}
    </MenuPrimitive.LinkItem>
  )
}

/**
 * The menu at the bottom of the rail (the player's or the manager's), opening to the right, its foot level with the
 * trigger. `trigger` is what the button shows (a 44 px head with 6 px corners); `current` gives it the open-page look (the
 * player's Beállítások). Its LinkItems take `closeOnClick` and `railMenuRow`.
 */
export function RailMenu({
  label,
  trigger,
  current = false,
  children,
}: {
  label: string
  trigger: ReactNode
  current?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useOpenOnThisPage()

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <Tooltip disabled={open}>
        <TooltipTrigger
          render={<DropdownMenuTrigger aria-label={label} data-current={current || undefined} className={railItem(current)} />}
        >
          {current && <CurrentBar />}
          {trigger}
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent side="right" align="end" sideOffset={16} className={cn('min-w-56 rounded-xl p-1.5 ring-0', popupLook)}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
