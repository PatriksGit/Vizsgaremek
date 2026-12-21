import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { MouseEventHandler, ReactElement, ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { popupLook } from '@/components/app/Panel'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { isActive, type NavGroupItem, type NavLinkItem } from '@/features/app/nav'
import { useOpenOnThisPage } from '@/hooks/useOpenOnThisPage'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

/**
 * A row of a bottom menu (the account menu, the manager's menu) and of a group's panel; lit by the pointer or the arrows,
 * with the gold ring on keyboard focus -- why: the highlight alone (bg-sunken on the popover) is all but invisible.
 */
export const railMenuRow = `flex h-10 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-semibold select-none ${focusRing}`

/**
 * A rail item, whatever it opens (`render`: a link or a menu's trigger), named by `label`. The label is its tooltip too,
 * hidden while the item's own panel is `open`, or it would cover the panel's first row. A 58 px rounded square with the
 * icon; the open page (highlight "B", owner 2026-12-03) is a soft raised square with a faint inset edge and a gold icon.
 * The 18 px corners and the rail's 32 px are not on the site's radius scale (--radius 4 px).
 */
function RailItem({
  label,
  current,
  open = false,
  render,
  children,
}: {
  label: string
  current: boolean
  open?: boolean
  render: ReactElement
  children: ReactNode
}) {
  return (
    <Tooltip disabled={open}>
      <TooltipTrigger
        render={render}
        aria-label={label}
        data-current={current || undefined}
        className={cn(
          'relative grid size-14.5 shrink-0 cursor-pointer place-items-center rounded-[18px] [@media(max-height:30rem)]:h-11 transition-colors data-popup-open:bg-raised',
          current ? 'bg-raised text-primary inset-ring inset-ring-popup-border' : 'text-soft hover:bg-raised hover:text-foreground',
          focusRing,
        )}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * The open page's 3 px gold bar, out on the rail's inner left edge (the item sits 14 px in from it), level with the item:
 * the bottom menu's own (the player's Beállítások). The pages in the nav share one gliding bar (Rail.tsx useCurrentBar).
 */
function CurrentBar() {
  return <span aria-hidden="true" className="absolute top-3.5 bottom-3.5 -left-3.5 w-0.75 rounded-r-sm bg-primary" />
}

/** A page of its own on the rail: its icon, named by its label, marked while it (or a page under it) is open. */
export function RailLink({ item, current }: { item: NavLinkItem; current: boolean }) {
  return (
    <RailItem
      label={item.label}
      current={current}
      render={<Link to={item.to} aria-current={current ? 'page' : undefined} onClick={blurAfterPointerClick} />}
    >
      <FontAwesomeIcon icon={item.icon} className="size-5.25" aria-hidden="true" />
    </RailItem>
  )
}

/**
 * A group (today Rúnák): its icon opens a panel to the right on a click, Enter or Space, never on hover. The panel has
 * the group's name, then its pages on a thin tree line. The name is not a link: the group's own page only lists the same
 * pages, for the phone tab bar, which has no panel (owner, 2026-12-18). Not modal, so a click on another rail
 * icon follows it at once; Escape or a click outside closes it and hands the focus back to the icon.
 */
export function RailGroup({ item, current }: { item: NavGroupItem; current: boolean }) {
  const [open, setOpen] = useOpenOnThisPage()

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <RailItem label={item.label} current={current} open={open} render={<DropdownMenuTrigger />}>
        <FontAwesomeIcon icon={item.icon} className="size-5.25" aria-hidden="true" />
      </RailItem>
      <DropdownMenuContent
        side="right"
        align="start"
        // 16 clears the rail: the item's edge is 15 px in from the rail's outer edge (14 px inset + the 1 px border).
        sideOffset={16}
        className={cn('w-auto min-w-52 rounded-[18px] p-2.5 ring-0', popupLook)}
      >
        <MenuPrimitive.Group>
          <MenuPrimitive.GroupLabel className="px-3 pt-1.5 pb-2 text-xs font-bold text-faint select-none">
            {item.label}
          </MenuPrimitive.GroupLabel>
          {/* The tree line runs down from under the title to the middle of the last row; each row has a short tick. */}
          <div className="relative mt-0.5 flex flex-col gap-0.5 pl-5.5">
            <span aria-hidden="true" className="absolute top-0 bottom-5 left-3 border-l border-line" />
            {item.children.map((child) => (
              <GroupRow key={child.label} item={child} />
            ))}
          </div>
        </MenuPrimitive.Group>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The tick from the tree line to a row. */
const tick = 'relative before:absolute before:top-1/2 before:-left-2.5 before:w-2 before:border-t before:border-line'

/** A page in a group's panel. */
function GroupRow({ item }: { item: NavLinkItem }) {
  const { pathname } = useLocation()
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
 * player's Beállítások). Its rows are RailMenuLinks, and Items with `railMenuRow`.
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
      <RailItem label={label} current={current} open={open} render={<DropdownMenuTrigger />}>
        {current && <CurrentBar />}
        {trigger}
      </RailItem>
      <DropdownMenuContent side="right" align="end" sideOffset={16} className={cn('min-w-56 rounded-[18px] p-2.5 ring-0', popupLook)}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A page in a RailMenu; `current` while it is open. */
export function RailMenuLink({ item, current = false, onClick }: { item: NavLinkItem; current?: boolean; onClick?: MouseEventHandler }) {
  return (
    <MenuPrimitive.LinkItem
      closeOnClick
      onClick={onClick}
      render={<Link to={item.to} aria-current={current ? 'page' : undefined} />}
      className={cn(railMenuRow, 'text-foreground data-highlighted:bg-sunken')}
    >
      <FontAwesomeIcon icon={item.icon} className="size-3.75 text-muted-foreground" aria-hidden="true" />
      {item.label}
    </MenuPrimitive.LinkItem>
  )
}
