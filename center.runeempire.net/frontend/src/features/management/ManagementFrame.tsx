import { faArrowLeft, faBars, faRightFromBracket, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { PlayerHead } from '@/components/app/PlayerHead'
import { site } from '@/config/site'
import { isManagementNavActive, MANAGEMENT_FRAME_NAV, MANAGEMENT_NAV } from '@/features/app/nav'
import { useAccount } from '@/features/auth/queries'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import { useManagementLogout } from './api'
import { IconButton } from './ui'

/** The logout's name: the sidebar's icon button and the phone panel's text button both say it. */
const LOGOUT_LABEL = 'Management kilépés'

/**
 * A row of the frame's menu: the icon and the label, 44 px tall, 14.5 px; gold and bold on the gold-tinted row while it
 * is the open page. The canvas's 10 px corners are not on the site's radius scale (--radius 4 px).
 */
function rowClass(current: boolean) {
  return cn(
    'flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[14.5px] transition-colors',
    focusRing,
    current ? 'bg-primary/10 font-bold text-primary' : 'font-medium text-soft hover:bg-sidebar-accent hover:text-foreground',
  )
}

/** "Vissza a Centerbe": a bordered, centred row at the bottom of the sidebar, back to the website's overview. */
const backClass = cn(
  'flex min-h-11 items-center justify-center gap-2.5 rounded-[10px] border border-line px-3 text-sm font-semibold text-soft transition-colors hover:bg-sidebar-accent hover:text-foreground',
  focusRing,
)

/** The phone panel's way out of Management, a quiet full-width text button (the sidebar has the icon). */
const logoutClass = cn(
  'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-3 text-sm font-semibold text-soft transition-colors hover:bg-sidebar-accent hover:text-foreground disabled:cursor-default disabled:opacity-60',
  focusRing,
)

/**
 * The logo with "RuneEmpire" in the serif and the small "MANAGEMENT" kicker under it: centred in the sidebar, on the
 * left of the phone bar. Not a link (it was none before; the menu navigates).
 */
function Logo({ phone }: { phone?: boolean }) {
  return (
    <div className={cn('flex items-center', phone ? 'gap-2.5' : 'justify-center gap-3 px-2')}>
      <img
        src={site.logoUrl}
        alt=""
        width={phone ? 30 : 36}
        height={phone ? 30 : 36}
        className={cn('shrink-0 object-contain', phone ? 'size-7.5' : 'size-9')}
      />
      <div className={cn('flex flex-col items-center', phone ? 'gap-0.75' : 'gap-1')}>
        <span className={cn('font-heading leading-[1.1] text-foreground', phone ? 'text-[19px]' : 'text-[22px]')}>{site.name}</span>
        <span
          className={cn(
            'leading-none font-bold text-muted-foreground uppercase',
            phone ? 'text-[9.5px] tracking-[0.18em]' : 'text-[10px] tracking-[0.2em]',
          )}
        >
          {MANAGEMENT_NAV.label}
        </span>
      </div>
    </div>
  )
}

/** The four pages; the desktop sidebar and the phone panel each name their own copy. */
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
      {LOGOUT_LABEL}
    </button>
  )
}

/**
 * The manager's card at the bottom of the sidebar: the head, the name, the Google address of the grant and the way
 * out as an icon, named "Management kilépés" like its tooltip and disabled while the logout is on its way.
 */
function ManagerCard({ email, logout }: { email: string; logout: ReturnType<typeof useManagementLogout> }) {
  const account = useAccount().data
  return (
    <div className="flex items-center gap-2.5 rounded-[12px] border border-border bg-card py-2.5 pr-1.5 pl-3">
      <PlayerHead name={account?.display_name} className="size-8 shrink-0 rounded-[6px]" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-bold text-foreground">{account?.display_name}</span>
        {/* One line with "…" when it is too long; the whole address is in the title. */}
        <span title={email} className="truncate text-[11.5px] text-muted-foreground">
          {email}
        </span>
      </div>
      <IconButton
        icon={faRightFromBracket}
        label={LOGOUT_LABEL}
        onClick={() => logout.mutate()}
        disabled={logout.isPending}
        size="md"
        className="border-transparent bg-transparent text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
      />
    </div>
  )
}

/**
 * The frame of every Management page (owner, 2026-12-01; restyled from the 2026-12-03 canvas, artboards Main and
 * MobilMain): it replaces the app's layout on /management/*. From md a 16rem sidebar: the logo with the "Management"
 * kicker under it, the four pages, and at the bottom "Vissza a Centerbe" over the manager's card with the way out.
 * Phones: a top bar (the logo on the left, the menu button on the right) whose "Menü" opens the pages, the way back
 * and the way out under it. The app's sidebar, tab bar and footer are not there.
 *
 * `email` is the Google address of the grant, handed down by ManagementPage -- why: the frame never asks
 * /management/me itself; a second observer mounted later would ask again, and every ask slides the grant.
 */
export function ManagementFrame({ email, children }: { email: string; children: ReactNode }) {
  const logout = useManagementLogout()

  return (
    <div className="flex min-h-svh text-sm leading-[1.45]">
      {/*
       * The first Tab stop: past the menu straight to the page. It moves the focus itself: following the
       * #tartalom fragment would add a history entry without the page's router state (as in AppLayout).
       */}
      <a
        href="#tartalom"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('tartalom')?.focus()
        }}
        className="sr-only z-50 rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Ugrás a tartalomra
      </a>

      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col gap-7 overflow-y-auto border-r border-sidebar-border bg-sidebar px-4 pt-6 pb-8 md:flex">
        <Logo />
        <FrameNav label={MANAGEMENT_NAV.label} />
        <div className="mt-auto flex flex-col gap-2.5">
          <BackToCenter />
          <ManagerCard email={email} logout={logout} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <PhoneBar logout={logout} />
        <main id="tartalom" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          {/*
           * A column with a gap: the pages put their parts straight into it and fill its whole width and the rest of the
           * height, as drawn (a list card with flex-1 reaches down, an empty state centres in it).
           */}
          <div className="flex w-full flex-1 flex-col gap-4 p-4 md:gap-5 md:px-8 md:pt-7 md:pb-8">{children}</div>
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
  const { key } = useLocation()
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === key
  const menuButton = useRef<HTMLButtonElement>(null)

  return (
    <header
      onKeyDown={(event) => {
        // Escape closes the open menu and hands the focus back to its button.
        if (event.key === 'Escape' && open) {
          setOpenOn(null)
          menuButton.current?.focus()
        }
      }}
      className="sticky top-0 z-30 border-b border-sidebar-border bg-sidebar md:hidden"
    >
      <div className="flex min-h-16 items-center justify-between gap-3 py-2 pr-2 pl-4">
        <Logo phone />
        <button
          ref={menuButton}
          type="button"
          aria-label="Menü"
          aria-expanded={open}
          aria-controls="management-menu"
          onClick={() => setOpenOn(open ? null : key)}
          className={cn(
            'grid size-11 cursor-pointer place-items-center rounded-[10px] text-foreground transition-colors hover:bg-sidebar-accent',
            focusRing,
          )}
        >
          <FontAwesomeIcon icon={open ? faXmark : faBars} className="size-5" aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div
          id="management-menu"
          className="absolute inset-x-0 top-full flex flex-col gap-3 border-b border-sidebar-border bg-sidebar px-4 pt-2 pb-4 shadow-lg"
        >
          <FrameNav label={`${MANAGEMENT_NAV.label} menü`} />
          <BackToCenter />
          <LogoutButton logout={logout} />
        </div>
      )}
    </header>
  )
}
