import { faArrowLeft, faBars, faRightFromBracket, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { PlayerHead } from '@/components/app/PlayerHead'
import { site } from '@/config/site'
import { isManagementNavActive, MANAGEMENT_FRAME_NAV, MANAGEMENT_NAV } from '@/features/app/nav'
import { useAccount } from '@/features/auth/queries'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import { useManagementLogout } from './api'

/** A row of the frame's menu: the icon and the label, 44 px tall; gold text on a gold-tinted row while it is the open page. */
function rowClass(current: boolean) {
  return cn(
    'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] transition-colors',
    focusRing,
    current ? 'bg-primary/10 font-bold text-primary' : 'font-semibold text-soft hover:bg-sidebar-accent hover:text-foreground',
  )
}

/** "Vissza a Centerbe": a bordered row above the menu, back to the website's overview. */
const backClass = cn(
  'flex min-h-11 items-center gap-2.5 rounded-lg border border-line px-3 py-2.5 font-semibold text-soft transition-colors hover:bg-sidebar-accent hover:text-foreground',
  focusRing,
)

/** The way out of Management, a quiet full-width button. */
const logoutClass = cn(
  'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm font-semibold text-soft transition-colors hover:bg-sidebar-accent hover:text-foreground disabled:cursor-default disabled:opacity-60',
  focusRing,
)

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
            <FontAwesomeIcon icon={item.icon} className="size-4 shrink-0" aria-hidden="true" />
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
      <FontAwesomeIcon icon={faArrowLeft} className="size-3.75 shrink-0" aria-hidden="true" />
      Vissza a Centerbe
    </Link>
  )
}

function LogoutButton({ logout }: { logout: ReturnType<typeof useManagementLogout> }) {
  return (
    <button type="button" onClick={() => logout.mutate()} disabled={logout.isPending} className={logoutClass}>
      <FontAwesomeIcon icon={faRightFromBracket} className="size-3.75 shrink-0" aria-hidden="true" />
      Management kilépés
    </button>
  )
}

/**
 * The frame of every Management page (owner, 2026-12-01, the redesign's canvas): it replaces the app's layout on
 * /management/*. From md a sidebar: the logo, "Vissza a Centerbe", the "Management" kicker, the four pages and at the
 * bottom the manager with the way out. Phones: a top bar whose "Menü" opens the same links under it. The app's
 * sidebar, tab bar and footer are not here.
 *
 * `email` is the Google address of the grant, handed down by ManagementPage -- why: the frame never asks
 * /management/me itself; a second observer mounted later would ask again, and every ask slides the grant.
 */
export function ManagementFrame({ email, children }: { email: string; children: ReactNode }) {
  const account = useAccount().data
  const logout = useManagementLogout()

  return (
    <div className="flex min-h-svh">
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

      <aside className="sticky top-0 hidden h-svh w-58 shrink-0 flex-col gap-5 overflow-y-auto border-r border-sidebar-border bg-sidebar px-4 py-6 md:flex">
        <div className="flex items-center gap-3 px-2">
          <img src={site.logoUrl} alt="" width={36} height={36} className="size-9 object-contain" />
          <span className="font-heading text-xl font-bold text-foreground">{site.name}</span>
        </div>
        <BackToCenter />
        <p className="px-3 text-[11px] font-extrabold tracking-widest text-muted-foreground uppercase">{MANAGEMENT_NAV.label}</p>
        <FrameNav label={MANAGEMENT_NAV.label} />

        <div className="mt-auto flex flex-col gap-2 rounded-xl border border-border bg-card p-3">
          <div className="flex items-center gap-3">
            <PlayerHead name={account?.display_name} className="size-8 shrink-0 rounded-sm" />
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-bold text-foreground">{account?.display_name}</span>
              {/* The whole address, wrapped anywhere: never cut with "…" (it says which Google account is signed in). */}
              <span className="text-xs wrap-anywhere text-muted-foreground">{email}</span>
            </div>
          </div>
          <LogoutButton logout={logout} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <PhoneBar logout={logout} />
        <main id="tartalom" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          {/* A column with a gap: the pages put their parts straight into it. */}
          <div className="mx-auto flex w-full max-w-290 flex-col gap-6 px-4 py-6 md:px-10 md:py-9">{children}</div>
        </main>
      </div>
    </div>
  )
}

/**
 * Phones: the logo and "Management" in a sticky bar; "Menü" opens the pages, "Vissza a Centerbe" and the way out as a
 * panel under it. The panel is not in the page while closed (jsdom applies no md: rule, so a test would see both
 * menus), and it closes when the address changes: open belongs to the location it was opened on.
 */
function PhoneBar({ logout }: { logout: ReturnType<typeof useManagementLogout> }) {
  const { key } = useLocation()
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === key

  return (
    <header className="sticky top-0 z-30 border-b border-sidebar-border bg-sidebar md:hidden">
      <div className="flex h-15 items-center gap-2.5 px-4">
        <img src={site.logoUrl} alt="" width={34} height={34} className="size-8.5 object-contain" />
        <span className="font-heading text-lg font-bold text-foreground">{MANAGEMENT_NAV.label}</span>
        <button
          type="button"
          aria-label="Menü"
          aria-expanded={open}
          aria-controls="management-menu"
          onClick={() => setOpenOn(open ? null : key)}
          className={cn(
            'ml-auto grid size-11 cursor-pointer place-items-center rounded-lg text-soft transition-colors hover:bg-sidebar-accent hover:text-foreground',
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
