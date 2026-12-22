import { Button } from '@base-ui/react/button'
import { faArrowLeft, faBars, faRightFromBracket, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useRef } from 'react'
import { Link, useLocation } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { isActive, MANAGEMENT_FRAME_NAV, MANAGEMENT_NAV, PAGES } from '@/config/nav'
import { site } from '@/config/site'
import { BACK_TO_CENTER_LABEL, MANAGEMENT_LOGOUT_LABEL, type useManagementLogout } from '@/features/management/signIn/api'
import { useOpenOnThisPage } from '@/hooks/useOpenOnThisPage'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

/**
 * A row of the frame's menu: the icon and the label, 44 px tall, 15 px; gold and bold on the gold-tinted row while it
 * is the open page. The canvas's 10 px corners are not on the site's radius scale (--radius 4 px).
 */
function rowClass(current: boolean) {
  return cn(
    'flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] transition-colors',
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
  'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 text-[15px] font-semibold text-soft transition-colors hover:bg-sunken hover:text-foreground aria-disabled:cursor-default aria-disabled:opacity-60',
  focusRing,
)

/**
 * The phone bar's logo: "RuneEmpire" in the serif with the small "MANAGEMENT" kicker under it. Not a link (the menu
 * navigates). The desktop rail has only the round logo (RailLogo), with no name or kicker. The image and the name grow
 * with the browser's text size only up to a share of the window (the same as at 100 % on a 320 px phone) -- why: at
 * 200 % they pushed "Menü" off a 390 px screen.
 */
function Logo() {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <img src={site.logoUrl} alt="" width={30} height={30} className="size-[min(1.875rem,9.375vw)] shrink-0 object-contain" />
      <div className="flex flex-col items-center gap-0.75">
        <span className="font-heading text-[min(1.25rem,6.25vw)] leading-[1.1] text-foreground">{site.serverName}</span>
        <span className="text-[10px] leading-none font-bold tracking-[0.18em] text-muted-foreground uppercase">
          {MANAGEMENT_NAV.label}
        </span>
      </div>
    </div>
  )
}

/** The phone panel's four pages, with their labels (the rail shows them as icons, RailLink). */
function FrameNav() {
  const { pathname } = useLocation()
  return (
    <nav aria-label={`${MANAGEMENT_NAV.label} menü`} className="flex flex-col gap-1">
      {MANAGEMENT_FRAME_NAV.map((item) => {
        const current = isActive(item, pathname)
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
    <Link to={PAGES.home} onClick={blurAfterPointerClick} className={backClass}>
      <FontAwesomeIcon icon={faArrowLeft} className="size-4 shrink-0" aria-hidden="true" />
      {BACK_TO_CENTER_LABEL}
    </Link>
  )
}

/** The phone panel's logout, with its text. It keeps the keyboard focus while it is off: a failed logout stays here. */
function LogoutButton({ logout }: { logout: ReturnType<typeof useManagementLogout> }) {
  return (
    <Button onClick={() => logout.mutate()} disabled={logout.isPending} focusableWhenDisabled className={logoutClass}>
      <FontAwesomeIcon icon={faRightFromBracket} className="size-4.5 shrink-0" aria-hidden="true" />
      {MANAGEMENT_LOGOUT_LABEL}
    </Button>
  )
}

/**
 * Phones: the top bar of MobilMain, the logo with its kicker on the left and the menu button on the right; "Menü" opens
 * the pages, "Vissza a Centerbe" and the way out as a panel under it. The panel is not in the page while closed (jsdom
 * applies no md: rule, so a test would see both menus), and it closes when the address changes: open belongs to the
 * location it was opened on.
 */
export function PhoneBar({ logout }: { logout: ReturnType<typeof useManagementLogout> }) {
  const [open, setOpen] = useOpenOnThisPage()
  const menuButton = useRef<HTMLButtonElement>(null)

  /** Closes the menu and hands the focus back to its button (Escape, a tap beside the panel). */
  function closeToButton() {
    setOpen(false)
    menuButton.current?.focus()
  }

  return (
    <header
      onBlur={(event) => {
        // Tab out of the header into the dimmed page closes the menu; the focus stays where the player took it.
        if (open && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) closeToButton()
      }}
      className="sticky top-0 z-30 border-b border-border bg-sidebar md:hidden"
    >
      <div className="flex min-h-16 items-center justify-between gap-3 py-2 pr-2 pl-[min(1rem,5vw)]">
        <Logo />
        <button
          ref={menuButton}
          type="button"
          aria-label="Menü"
          aria-expanded={open}
          aria-controls="management-menu"
          onClick={() => setOpen(!open)}
          className={cn(
            'grid size-11 shrink-0 cursor-pointer place-items-center rounded-[10px] text-foreground transition-colors hover:bg-sunken',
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
          onClick={closeToButton}
          className="fade-in fixed inset-x-0 top-16 bottom-0 bg-black/60"
        />
      )}
      {open && (
        <div
          id="management-menu"
          // A phone on its side is lower than the menu: it scrolls in itself (the header is sticky, the page cannot bring its end in).
          className="drop-in absolute inset-x-0 top-full flex max-h-[calc(100svh-4rem)] flex-col gap-3 border-b border-border overflow-y-auto bg-sidebar px-4 pt-2 pb-4 shadow-lg"
        >
          <FrameNav />
          <BackToCenter />
          <LogoutButton logout={logout} />
        </div>
      )}
    </header>
  )
}
