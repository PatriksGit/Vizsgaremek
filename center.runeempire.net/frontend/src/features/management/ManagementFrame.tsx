import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { faArrowLeft, faBars, faRightFromBracket, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Rail, RailLink, RailLogo, RailMenu, railMenuRow } from '@/components/app/Rail'
import { SkipLink } from '@/components/app/SkipLink'
import { site } from '@/config/site'
import { isManagementNavActive, MANAGEMENT_FRAME_NAV, MANAGEMENT_NAV } from '@/features/app/nav'
import { useAccount } from '@/features/auth/queries'
import { useOpenOnThisPage } from '@/hooks/useOpenOnThisPage'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import { MANAGEMENT_LOGOUT_LABEL, useManagementLogout } from './api'
import { ManagementLogoutItem } from './ManagementLogoutItem'

/**
 * A row of the frame's menu: the icon and the label, 44 px tall, 14.5 px; gold and bold on the gold-tinted row while it
 * is the open page. The canvas's 10 px corners are not on the site's radius scale (--radius 4 px).
 */
function rowClass(current: boolean) {
  return cn(
    'flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[14.5px] transition-colors',
    focusRing,
    current ? 'bg-primary/10 font-bold text-primary' : 'font-medium text-soft hover:bg-sunken hover:text-foreground',
  )
}

/** The phone panel's "Vissza a Centerbe": a bordered, centred row back to the website's overview. */
const backClass = cn(
  'flex min-h-11 items-center justify-center gap-2.5 rounded-[10px] border border-line px-3 text-sm font-semibold text-soft transition-colors hover:bg-sunken hover:text-foreground',
  focusRing,
)

/** The phone panel's way out of Management, a quiet full-width text button (the rail has it in the manager's menu). */
const logoutClass = cn(
  'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-3 text-sm font-semibold text-soft transition-colors hover:bg-sunken hover:text-foreground disabled:cursor-default disabled:opacity-60',
  focusRing,
)

/**
 * The phone bar's logo: "RuneEmpire" in the serif with the small "MANAGEMENT" kicker under it. Not a link (the menu
 * navigates). The desktop rail has only the round logo (RailLogo), with no name or kicker.
 */
function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <img src={site.logoUrl} alt="" width={30} height={30} className="size-7.5 shrink-0 object-contain" />
      <div className="flex flex-col items-center gap-0.75">
        <span className="font-heading text-[19px] leading-[1.1] text-foreground">{site.name}</span>
        <span className="text-[9.5px] leading-none font-bold tracking-[0.18em] text-muted-foreground uppercase">
          {MANAGEMENT_NAV.label}
        </span>
      </div>
    </div>
  )
}

/** The phone panel's four pages, with their labels (the rail shows them as icons, RailLink). */
function FrameNav({ label }: { label: string }) {
  const { pathname } = useLocation()
  return (
    <nav aria-label={label} className="flex flex-col gap-1">
      {MANAGEMENT_FRAME_NAV.map((item) => {
        const current = isManagementNavActive(item, pathname)
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={blurAfterPointerClick}
            aria-current={current ? 'page' : undefined}
            className={rowClass(current)}
          >
            <FontAwesomeIcon icon={item.icon} className="size-4.5 shrink-0" aria-hidden="true" />
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}

function BackToCenter() {
  return (
    <Link to="/" onClick={blurAfterPointerClick} className={backClass}>
      <FontAwesomeIcon icon={faArrowLeft} className="size-4 shrink-0" aria-hidden="true" />
      Vissza a Centerbe
    </Link>
  )
}

/** The phone panel's logout, with its text. */
function LogoutButton({ logout }: { logout: ReturnType<typeof useManagementLogout> }) {
  return (
    <button type="button" onClick={() => logout.mutate()} disabled={logout.isPending} className={logoutClass}>
      <FontAwesomeIcon icon={faRightFromBracket} className="size-3.75 shrink-0" aria-hidden="true" />
      {MANAGEMENT_LOGOUT_LABEL}
    </button>
  )
}

/**
 * The manager's head at the bottom of the rail ("Management fiók"): its menu is headed by the manager's name and the
 * grant's Google address, then "Vissza a Centerbe" and "Management kilépés" (disabled while the logout is on its way).
 */
function ManagerMenu({ email, logout }: { email: string; logout: ReturnType<typeof useManagementLogout> }) {
  const account = useAccount().data
  return (
    // 52 px and round, as the player rail's head (AccountMenu).
    <RailMenu label="Management fiók" trigger={<PlayerHead name={account?.display_name} className="size-11 rounded-[6px]" />}>
      {/* Base UI hides the label from screen readers and names the group with it, so the rows are read as the manager's. */}
      <MenuPrimitive.Group>
        <MenuPrimitive.GroupLabel className="flex min-w-0 flex-col px-3 pt-1.5 pb-2">
          <span className="truncate font-bold text-foreground">{account?.display_name}</span>
          {/* One line with "…" when it is too long (the menu is a fixed width); the whole address is in the title. */}
          <span title={email} className="truncate text-xs text-muted-foreground">
            {email}
          </span>
        </MenuPrimitive.GroupLabel>
        <MenuPrimitive.LinkItem
          closeOnClick
          render={<Link to="/" />}
          className={cn(railMenuRow, 'text-foreground data-highlighted:bg-sunken')}
        >
          <FontAwesomeIcon icon={faArrowLeft} className="size-3.75 text-muted-foreground" aria-hidden="true" />
          Vissza a Centerbe
        </MenuPrimitive.LinkItem>
        <ManagementLogoutItem logout={logout} />
      </MenuPrimitive.Group>
    </RailMenu>
  )
}

/**
 * The frame of every Management page (owner, 2026-12-01; restyled from the 2026-12-03 canvas, artboards Main and
 * MobilMain; the icon rail 2026-12-03): it replaces the app's layout on /management/*. From md the same icon rail as
 * the player site: the round logo (not a link, no name or kicker), the four pages as icons, and at the bottom the
 * manager's head, whose menu holds the name, the grant's address, "Vissza a Centerbe" and the way out.
 * Phones: a top bar (the logo with its kicker on the left, the menu button on the right) whose "Menü" opens the pages,
 * the way back and the way out under it. The app's rail, tab bar and footer are not there.
 *
 * `email` is the Google address of the grant, handed down by ManagementPage -- why: the frame never asks
 * /management/me itself; a second observer mounted later would ask again, and every ask slides the grant.
 */
export function ManagementFrame({ email, children }: { email: string; children: ReactNode }) {
  const logout = useManagementLogout()
  const { pathname } = useLocation()

  return (
    <div className="flex min-h-svh text-sm leading-[1.45]">
      <SkipLink />

      <Rail label={MANAGEMENT_NAV.label} logo={<RailLogo />} footer={<ManagerMenu email={email} logout={logout} />}>
        {MANAGEMENT_FRAME_NAV.map((item) => (
          <RailLink key={item.to} item={item} current={isManagementNavActive(item, pathname)} />
        ))}
      </Rail>

      <div className="flex min-w-0 flex-1 flex-col">
        <PhoneBar logout={logout} />
        <main id="tartalom" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          {/*
           * A column with a gap: the pages put their parts straight into it and fill its whole width and the rest of the
           * height, as drawn (a list card with flex-1 reaches down, an empty state centres in it).
           */}
          {/* Keyed by the path, so each page eases in once as it opens (view-in); a filter in the query keeps it. */}
          <div key={pathname} className="view-in flex w-full flex-1 flex-col gap-4 p-4 md:gap-5 md:px-8 md:pt-7 md:pb-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}

/**
 * Phones: the top bar of MobilMain, the logo with its kicker on the left and the menu button on the right; "Menü" opens
 * the pages, "Vissza a Centerbe" and the way out as a panel under it. The panel is not in the page while closed (jsdom
 * applies no md: rule, so a test would see both menus), and it closes when the address changes: open belongs to the
 * location it was opened on.
 */
function PhoneBar({ logout }: { logout: ReturnType<typeof useManagementLogout> }) {
  const [open, setOpen] = useOpenOnThisPage()
  const menuButton = useRef<HTMLButtonElement>(null)

  return (
    <header
      onBlur={(event) => {
        // Tab out of the header into the dimmed page closes the menu; the focus stays where the player took it.
        if (open && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        // Escape closes the open menu and hands the focus back to its button.
        if (event.key === 'Escape' && open) {
          setOpen(false)
          menuButton.current?.focus()
        }
      }}
      className="sticky top-0 z-30 border-b border-border bg-sidebar md:hidden"
    >
      <div className="flex min-h-16 items-center justify-between gap-3 py-2 pr-2 pl-4">
        <Logo />
        <button
          ref={menuButton}
          type="button"
          aria-label="Menü"
          aria-expanded={open}
          aria-controls="management-menu"
          onClick={() => setOpen(!open)}
          className={cn(
            'grid size-11 cursor-pointer place-items-center rounded-[10px] text-foreground transition-colors hover:bg-sunken',
            focusRing,
          )}
        >
          <FontAwesomeIcon icon={open ? faXmark : faBars} className="size-5" aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div
          data-testid="management-menu-scrim"
          aria-hidden="true"
          onClick={() => {
            setOpen(false)
            menuButton.current?.focus()
          }}
          className="fade-in fixed inset-x-0 top-16 bottom-0 bg-black/60"
        />
      )}
      {open && (
        <div
          id="management-menu"
          className="drop-in absolute inset-x-0 top-full flex flex-col gap-3 border-b border-border bg-sidebar px-4 pt-2 pb-4 shadow-lg"
        >
          <FrameNav label={`${MANAGEMENT_NAV.label} menü`} />
          <BackToCenter />
          <LogoutButton logout={logout} />
        </div>
      )}
    </header>
  )
}
