/**
 * The Management frame (owner, 2026-12-01, management redesign): /management/* leaves the app's layout for its own
 * frame -- from md the icon rail with the four pages and, at the bottom, the manager's menu (the way back to the Center
 * and the way out); on phones a top bar whose "Menü" opens the same links. The app's rail, tab bar and footer are not
 * there. Nothing of the frame shows before the grant is sure. Rendered through the app's real router (App.tsx), so the
 * route tree is the real one.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { site } from '@/config/site'
import { ACCOUNT_NAV, isActive, isManagementNavActive, MANAGEMENT_FRAME_NAV } from '@/features/app/nav'
import type { Account } from '@/features/auth/api'
import type { Handler, Reply } from '@/test/fakeBackend'
import { stubBrowserApis } from '@/test/fakeBackend'
import { leaveManagement, openManagerMenu } from '@/test/managementMenu'

// The overview is not on this path: a stand-in keeps jsdom away from its charts and WebGL. The app's layout stays real.
vi.mock('@/features/home/HomePage', () => ({ HomePage: () => <p>FŐOLDAL</p> }))

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const GOOGLE = '/api/management/google/redirect'

const ACCOUNT: Account = {
  uuid: 'u-1',
  username: 'boss',
  display_name: 'Boss',
  // Not the Google address: the frame must show the one the grant was given to.
  email: 'boss.player@example.com',
  two_factor_enabled: false,
  can_manage: true,
  registered_at: '2026-01-01T00:00:00Z',
}

const SIGNED_IN: Reply = { status: 200, data: { data: { signed_in: true, email: 'boss@example.com', expires_at: '2099-01-01T00:00:00Z' } } }
const SIGNED_OUT: Reply = { status: 200, data: { data: { signed_in: false } } }

const replace = vi.fn()
const assign = vi.fn()

async function openApp(path: string, me: Handler = () => SIGNED_IN, logout: Handler = () => ({ status: 204 })) {
  // App keeps the router, the query client and the axios client as module singletons.
  vi.resetModules()
  const { installFakeBackend } = await import('@/test/fakeBackend')
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'GET /management/me': me,
    // The account menu's peek stays unanswered: these tests are about the frame.
    'GET /management/me?peek=1': () => new Promise<Reply>(() => {}),
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /management/ranks': () => ({ status: 200, data: { data: [] } }),
    'POST /management/logout': logout,
  })
  // The address first, on the real location: the stub below is a copy of it, read by the router once at its start.
  vi.unstubAllGlobals()
  window.history.pushState({}, '', path)
  vi.stubGlobal('location', { ...window.location, replace, assign })
  const { default: App } = await import('@/App')
  render(<App />)
  return calls
}

/** The address the router went to: jsdom's own location (window.location is the stub, a copy of the start). */
const address = () => document.location.pathname

const frameNav = () => screen.findByRole('navigation', { name: 'Management' })

describe('the Management frame', { timeout: 15_000 }, () => {
  beforeAll(stubBrowserApis)
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    window.history.pushState({}, '', '/')
  })

  it('shows the four pages, the way back and the manager', async () => {
    await openApp('/management')

    const nav = await frameNav()
    const links = within(nav).getAllByRole('link')
    // Icons only on the rail: each page is named by its aria-label.
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual(['Áttekintés', 'Játékosok', 'Gazdaság', 'Napló'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/management',
      '/management/jatekosok',
      '/management/gazdasag',
      '/management/naplo',
    ])

    const menu = await openManagerMenu()
    expect(within(menu).getByRole('menuitem', { name: 'Vissza a Centerbe' }).getAttribute('href')).toBe('/')
    expect(within(menu).getByText('Boss')).toBeTruthy()
    expect(within(menu).getByText('boss@example.com')).toBeTruthy()
    expect(within(menu).getByRole('menuitem', { name: 'Management kilépés' })).toBeTruthy()
  })

  // The icon rail (2026-12-03): the manager's head at the bottom opens a menu in place of the old card and link.
  it('the menu is headed by the manager, then the way back and the way out', async () => {
    await openApp('/management')
    await frameNav()

    const menu = await openManagerMenu()
    const name = within(menu).getByText('Boss')
    const address = within(menu).getByText('boss@example.com')
    const back = within(menu).getByRole('menuitem', { name: 'Vissza a Centerbe' })
    const logout = within(menu).getByRole('menuitem', { name: 'Management kilépés' })

    const follows = (first: Node, second: Node) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(name, address)).toBe(true)
    expect(follows(address, back)).toBe(true)
    expect(follows(back, logout)).toBe(true)
  })

  it('the rail has the logo without a link or a kicker; the phone bar keeps its kicker', async () => {
    await openApp('/management')
    await frameNav()

    // The rail shows the logo image, outside any link (no tab stop), and carries no name; only the phone bar says
    // "RuneEmpire", with "Management" right under it.
    const rail = (await frameNav()).closest('aside')
    const logo = rail?.querySelector(`img[src="${site.logoUrl}"]`)
    expect(logo).toBeTruthy()
    expect(logo?.closest('a')).toBeNull()
    expect(screen.queryByRole('link', { name: 'RuneEmpire' })).toBeNull()
    const names = screen.getAllByText('RuneEmpire')
    expect(names).toHaveLength(1)
    expect(names[0].nextElementSibling?.textContent).toBe('Management')
  })

  it('marks the open page', async () => {
    const current = async () =>
      within(await frameNav())
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page')
        .map((link) => link.getAttribute('aria-label'))

    await openApp('/management/jatekosok')
    expect(await current()).toEqual(['Játékosok'])
    cleanup()

    await openApp('/management/gazdasag/uj-rang')
    expect(await current()).toEqual(['Gazdaság'])
    cleanup()

    await openApp('/management')
    expect(await current()).toEqual(['Áttekintés'])
  })

  it('the app menu is not there', async () => {
    await openApp('/management')
    await frameNav()

    expect(screen.queryByRole('link', { name: 'Főoldal' })).toBeNull()
    // The app's rail and its tab bar are both named "Főmenü".
    expect(screen.queryByRole('navigation', { name: 'Főmenü' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Fiók menü' })).toBeNull()
  })

  it('nothing of the frame shows while the grant is asked, on the way to Google, or after a failure', async () => {
    // Asked: /me has not answered yet.
    await openApp('/management', () => new Promise<Reply>(() => {}))
    expect((await screen.findByRole('status')).textContent).toBe('Betöltés…')
    expect(screen.queryByRole('link', { name: 'Áttekintés' })).toBeNull()
    cleanup()

    // On the way to Google.
    await openApp('/management', () => SIGNED_OUT)
    await waitFor(() => expect(replace).toHaveBeenCalledWith(GOOGLE))
    expect(screen.queryByRole('link', { name: 'Áttekintés' })).toBeNull()
    cleanup()

    // A failure: the reason, and only a way back to the Center.
    await openApp('/management', () => ({ status: 500, data: { message: 'Server Error' } }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Áttekintés' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Vissza a Centerbe' }).getAttribute('href')).toBe('/')
  })

  it('Management kilépés leaves for home; its row is disabled while the logout is on its way', async () => {
    let answerLogout: (reply: Reply) => void = () => {}
    const pendingLogout = () =>
      new Promise<Reply>((resolve) => {
        answerLogout = resolve
      })
    const calls = await openApp('/management/naplo', undefined, pendingLogout)
    await frameNav()

    await leaveManagement()
    await waitFor(() => expect(calls).toContain('POST /management/logout'))

    // The click closed the menu; open again, the row cannot send a second logout.
    const row = within(await openManagerMenu()).getByRole('menuitem', { name: 'Management kilépés' })
    await waitFor(() => expect(row.getAttribute('aria-disabled')).toBe('true'))
    expect(row.hasAttribute('data-disabled')).toBe(true)

    await act(async () => answerLogout({ status: 204 }))

    expect(await screen.findByText('FŐOLDAL')).toBeTruthy()
    expect(address()).toBe('/')
    expect(replace).not.toHaveBeenCalled()
  })

  it('the phone menu opens and closes', async () => {
    await openApp('/management')
    await frameNav()

    const button = screen.getByRole('button', { name: 'Menü' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    // Not in the page while closed: jsdom applies no md: rule, so the rail's links are the only ones.
    expect(screen.queryByRole('navigation', { name: 'Management menü' })).toBeNull()

    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    const panel = screen.getByRole('navigation', { name: 'Management menü' })
    expect(document.getElementById(button.getAttribute('aria-controls')!)?.contains(panel)).toBe(true)
    expect(within(panel).getAllByRole('link').map((link) => link.textContent)).toEqual(['Áttekintés', 'Játékosok', 'Gazdaság', 'Napló'])

    fireEvent.click(within(panel).getByRole('link', { name: 'Napló' }))

    await waitFor(() => expect(button.getAttribute('aria-expanded')).toBe('false'))
    expect(screen.queryByRole('navigation', { name: 'Management menü' })).toBeNull()
    expect(address()).toBe('/management/naplo')
  })

  it('Escape closes the phone menu and returns the focus to the Menü button', async () => {
    await openApp('/management')
    await frameNav()

    const button = screen.getByRole('button', { name: 'Menü' })
    fireEvent.click(button)
    const panel = screen.getByRole('navigation', { name: 'Management menü' })
    within(panel).getAllByRole('link')[0].focus()

    fireEvent.keyDown(within(panel).getAllByRole('link')[0], { key: 'Escape' })

    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('navigation', { name: 'Management menü' })).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('Tab out of the header closes the phone menu and leaves the focus where it went', async () => {
    await openApp('/management')
    await frameNav()

    const button = screen.getByRole('button', { name: 'Menü' })
    fireEvent.click(button)
    const panel = screen.getByRole('navigation', { name: 'Management menü' })
    within(panel).getAllByRole('link')[0].focus()
    // Inside the header the menu stays open.
    button.focus()
    expect(button.getAttribute('aria-expanded')).toBe('true')

    const outside = document.createElement('button')
    document.body.append(outside)
    try {
      outside.focus()
      await waitFor(() => expect(button.getAttribute('aria-expanded')).toBe('false'))
      expect(screen.queryByRole('navigation', { name: 'Management menü' })).toBeNull()
      expect(document.activeElement).toBe(outside)
    } finally {
      outside.remove()
    }
  })

  it('the phone menu has a scrim under the panel: a click on it closes the menu and focuses Menü', async () => {
    await openApp('/management')
    await frameNav()

    const button = screen.getByRole('button', { name: 'Menü' })
    expect(screen.queryByTestId('management-menu-scrim')).toBeNull()

    fireEvent.click(button)
    const scrim = screen.getByTestId('management-menu-scrim')
    expect(scrim.getAttribute('aria-hidden')).toBe('true')
    // Under the bar (top-16), over the page, and below the panel.
    expect(scrim.className).toContain('fixed')
    expect(scrim.className).toContain('top-16')
    expect(scrim.className).toContain('bg-black/60')
    expect(scrim.closest('header')?.querySelector('#management-menu')).not.toBeNull()

    fireEvent.click(scrim)

    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByTestId('management-menu-scrim')).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('the menu keeps the whole Google address: one line, the full address in its title', async () => {
    await openApp('/management')
    await frameNav()

    const address = within(await openManagerMenu()).getByText('boss@example.com')
    expect(address.getAttribute('title')).toBe('boss@example.com')
    expect(address.className).toContain('truncate')
  })

  // Moved from the removed hub test (2026-12-01): the sign-in flow on a tool path, and the tool pages inside the frame.
  it('tool page without a grant forwards to Google', async () => {
    await openApp('/management/jatekosok?by=ip&q=85', () => SIGNED_OUT)

    await waitFor(() => expect(replace).toHaveBeenCalledWith(GOOGLE))
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('refused sign-in on a tool path toasts and goes home', async () => {
    await openApp('/management/naplo?error=management.not_allowed&email=x%40example.com')

    expect(await screen.findByText('FŐOLDAL')).toBeTruthy()
    expect(toastMock.error).toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
  })

  it('a deep link opens the Gazdaság page inside the frame', async () => {
    await openApp('/management/gazdasag')

    expect(await screen.findByRole('heading', { level: 1, name: 'Gazdaság' })).toBeTruthy()
    expect(await screen.findByText('Még nincs rang')).toBeTruthy()
  })

  it('the Napló page shows the log', async () => {
    await openApp('/management/naplo')

    expect(await screen.findByRole('heading', { level: 1, name: 'Napló' })).toBeTruthy()
    expect(await screen.findByText('Még nincs bejegyzés')).toBeTruthy()
  })
})

// The pages are the frame's, not the app's account area (the rail's head, the Fiók tab); the frame's own menu marks them.
it("the tool pages are the frame's, not the account area", () => {
  expect(isActive(ACCOUNT_NAV, '/management')).toBe(false)
  expect(isActive(ACCOUNT_NAV, '/management/naplo')).toBe(false)
  expect(isActive(ACCOUNT_NAV, '/beallitasok')).toBe(true)

  const marked = (pathname: string) =>
    MANAGEMENT_FRAME_NAV.filter((item) => isManagementNavActive(item, pathname)).map((item) => item.label)
  expect(marked('/management')).toEqual(['Áttekintés'])
  expect(marked('/management/naplo')).toEqual(['Napló'])
  expect(marked('/management/gazdasag/rangok/caster')).toEqual(['Gazdaság'])
  expect(marked('/management/gazdasag/uj-rang')).toEqual(['Gazdaság'])
  expect(marked('/managementx')).toEqual([])
})
