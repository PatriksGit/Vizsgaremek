/**
 * The Management frame (owner, 2026-12-01, management redesign): /management/* leaves the app's layout for its
 * own frame -- from md a sidebar with the four pages, the way back to the Center and the manager; on phones a top
 * bar whose "Menü" opens the same links. The app's sidebar, tab bar and footer are not there. Nothing of the frame
 * shows before the grant is sure. Rendered through the app's real router (App.tsx), so the route tree is the real one.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { isAccountArea, isManagementNavActive, MANAGEMENT_FRAME_NAV } from '@/features/app/nav'
import type { Account } from '@/features/auth/api'
import type { Handler, Reply } from '@/test/fakeBackend'
import { stubBrowserApis } from '@/test/fakeBackend'

// The overview is not on this path: a stand-in keeps jsdom away from its charts and WebGL. The app's layout stays real.
vi.mock('@/features/home/HomePage', () => ({ HomePage: () => <p>FŐOLDAL</p> }))

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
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

async function openApp(path: string, me: Handler = () => SIGNED_IN) {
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
    'POST /management/logout': () => ({ status: 204 }),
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
    expect(links.map((link) => link.textContent)).toEqual(['Áttekintés', 'Játékosok', 'Rangok', 'Napló'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/management',
      '/management/jatekosok',
      '/management/rangok',
      '/management/naplo',
    ])
    expect(screen.getByRole('link', { name: 'Vissza a Centerbe' }).getAttribute('href')).toBe('/')
    expect(screen.getByText('Boss')).toBeTruthy()
    expect(screen.getByText('boss@example.com')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Management kilépés' })).toBeTruthy()
  })

  // The 2026-12-03 restyle: the way back moved from above the menu to the bottom, over the manager's card.
  it('Vissza a Centerbe sits under the menu, above the manager', async () => {
    await openApp('/management')

    const nav = await frameNav()
    const back = screen.getByRole('link', { name: 'Vissza a Centerbe' })
    const manager = screen.getByText('boss@example.com')
    const logout = screen.getByRole('button', { name: 'Management kilépés' })

    const follows = (first: Node, second: Node) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(nav, back)).toBe(true)
    expect(follows(back, manager)).toBe(true)
    expect(follows(manager, logout)).toBe(true)
    // The logout is an icon: its name is its label, said again by the tooltip.
    expect(logout.getAttribute('title')).toBe('Management kilépés')
    expect(logout.textContent).toBe('')
  })

  it('the kicker belongs to the logo', async () => {
    await openApp('/management')
    await frameNav()

    // "RuneEmpire" with "Management" right under it, in the sidebar and in the phone bar alike; no separate kicker
    // line above the menu.
    const names = screen.getAllByText('RuneEmpire')
    expect(names).toHaveLength(2)
    for (const name of names) expect(name.nextElementSibling?.textContent).toBe('Management')
    const nav = await frameNav()
    expect(nav.previousElementSibling?.textContent).not.toBe('Management')
  })

  it('marks the open page', async () => {
    const current = async () =>
      within(await frameNav())
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page')
        .map((link) => link.textContent)

    await openApp('/management/jatekosok')
    expect(await current()).toEqual(['Játékosok'])
    cleanup()

    await openApp('/management/uj-rang')
    expect(await current()).toEqual(['Rangok'])
    cleanup()

    await openApp('/management')
    expect(await current()).toEqual(['Áttekintés'])
  })

  it('the app menu is not there', async () => {
    await openApp('/management')
    await frameNav()

    expect(screen.queryByRole('link', { name: 'Főoldal' })).toBeNull()
    // The app's sidebar and its tab bar are both named "Főmenü".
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

  it('Management kilépés leaves for home', async () => {
    const calls = await openApp('/management/naplo')
    await frameNav()

    fireEvent.click(screen.getByRole('button', { name: 'Management kilépés' }))

    expect(await screen.findByText('FŐOLDAL')).toBeTruthy()
    expect(calls).toContain('POST /management/logout')
    expect(address()).toBe('/')
    expect(replace).not.toHaveBeenCalled()
  })

  it('the phone menu opens and closes', async () => {
    await openApp('/management')
    await frameNav()

    const button = screen.getByRole('button', { name: 'Menü' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    // Not in the page while closed: jsdom applies no md: rule, so the sidebar's links are the only ones.
    expect(screen.queryByRole('navigation', { name: 'Management menü' })).toBeNull()

    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    const panel = screen.getByRole('navigation', { name: 'Management menü' })
    expect(document.getElementById(button.getAttribute('aria-controls')!)?.contains(panel)).toBe(true)
    expect(within(panel).getAllByRole('link').map((link) => link.textContent)).toEqual(['Áttekintés', 'Játékosok', 'Rangok', 'Napló'])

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

  it('the manager card keeps the whole Google address: one line, the full address in its title', async () => {
    await openApp('/management')
    await frameNav()

    const address = screen.getByText('boss@example.com')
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

  it('a deep link opens the Rangok list inside the frame', async () => {
    await openApp('/management/rangok')

    expect(await screen.findByRole('heading', { level: 1, name: 'Rangok' })).toBeTruthy()
    expect(await screen.findByText('Még nincs rang.')).toBeTruthy()
  })

  it('the Napló page shows the log', async () => {
    await openApp('/management/naplo')

    expect(await screen.findByRole('heading', { level: 1, name: 'Napló' })).toBeTruthy()
    expect(await screen.findByText('Még nincs bejegyzés.')).toBeTruthy()
  })
})

// The pages are the frame's, not the app's account area (the gear, the Fiók tab); the frame's own menu marks them.
it("the tool pages are the frame's, not the account area", () => {
  expect(isAccountArea('/management')).toBe(false)
  expect(isAccountArea('/management/naplo')).toBe(false)
  expect(isAccountArea('/beallitasok')).toBe(true)

  const marked = (pathname: string) =>
    MANAGEMENT_FRAME_NAV.filter((item) => isManagementNavActive(item, pathname)).map((item) => item.label)
  expect(marked('/management')).toEqual(['Áttekintés'])
  expect(marked('/management/naplo')).toEqual(['Napló'])
  expect(marked('/management/rangok/caster')).toEqual(['Rangok'])
  expect(marked('/management/uj-rang')).toEqual(['Rangok'])
  expect(marked('/managementx')).toEqual([])
})
