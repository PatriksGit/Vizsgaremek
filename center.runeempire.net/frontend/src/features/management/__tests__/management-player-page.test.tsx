/**
 * One player's page in Management (restyled to the 2026-12-03 canvas, artboards Adatlap, AdatlapAktiv, AzonosIp,
 * MobilAdatlap, MobilAzonosIp): the header card (tags, the lock banner), the four tiles (Vásárolt rang, Rúna with its
 * change popup, Büntetések, Fiókok azonos IP-ről with its popup), the Fiók card (the e-mail change and switching 2FA off, each
 * confirmed first, both disabled on a manager's account), Előzmények, the Büntetések card and the page's own states.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { MANAGEMENT_PAGES, managementPlayerPage } from '@/features/app/nav'
import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import type { ManagementAction, ManagementPlayerResponse } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { budapestDayAndTime, countFormat } from '@/lib/budapest'
import { installFakeBackend, stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'
import { matchOnly, TABLET } from '@/test/media'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  http.defaults.adapter = originalAdapter
})

/** The server's moment of every player answer (its Date header): "Ma" and the year are decided by it. */
const SERVER_NOW = 'Thu, 26 Nov 2026 12:00:00 GMT'

const STEVE: ManagementPlayerResponse = {
  name: 'Steve',
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  email: 'steve@example.com',
  registered_at: '2026-10-11T08:00:00Z',
  registered_ip: '1.2.3.4',
  last_login_at: '2026-11-25T18:30:00Z',
  last_ip: '5.6.7.8',
  two_factor_enabled: true,
  locked: false,
  lock: null,
  protected: false,
  online: true,
  rank: { group: 'archmage', name: 'Archmage', color: '#9B7BFF', expires_at: null },
  shop_rank: { group: 'caster', name: 'Caster', color: '#33CCFF', expires_at: '2026-12-26T22:59:59Z' },
  runes: 12500,
  punishments: [],
  same_ip_accounts: [],
  unavailable: [],
}

const BARE: ManagementPlayerResponse = {
  ...STEVE,
  name: 'Fresh',
  email: null,
  registered_ip: null,
  last_login_at: null,
  last_ip: null,
  two_factor_enabled: false,
  online: false,
}

const ok = (player: ManagementPlayerResponse): Reply => ({ status: 200, data: { data: player }, headers: { date: SERVER_NOW } })
const pending = () => new Promise<Reply>(() => {})
const noActions: Handler = () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } })

/** The shop's list (GET /ranks), which RankImage reads the prefix images from. */
function shopRank(group: string, name: string, prefixUrl: string | null) {
  return { group, name, details: '', gif_url: null, prefix_url: prefixUrl, prices: [], season_ends_at: null, color: null }
}
const noShopRanks: Handler = () => ({ status: 200, data: { data: [] } })

function renderPage(player: ManagementPlayerResponse = STEVE, routes: Record<string, Handler> = {}) {
  const calls = installFakeBackend({
    [`GET /management/players/${player.name}`]: () => ok(player),
    'GET /management/actions': noActions,
    'GET /ranks': noShopRanks,
    ...routes,
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[managementPlayerPage(player.name)]}>
        <Routes>
          <Route path="management/jatekosok/:name" element={<ManagementPlayerPage />} />
          <Route path="management/jatekosok" element={<h1>Játékosok listája</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { calls, invalidate }
}

/** The page is in: the cards are there (the loading page has only the name's <title>), its name the h1. */
async function loaded(name = 'Steve') {
  await screen.findByRole('heading', { level: 2, name: 'Fiók' })
  return screen.getByRole('heading', { level: 1, name })
}

/** A card by its title (Card is a section without its own name). */
function card(title: string) {
  const section = screen.getByRole('heading', { name: title }).closest('section')
  if (!section) throw new Error(`no card ${title}`)
  return section as HTMLElement
}

/** The text of one row of a card, found by its label. */
const row = (title: string, label: string) => within(card(title)).getByText(label).closest('div')?.textContent ?? ''

/** A stat tile by its label: the label is the tile's own span (a card or the popup may carry the same words). */
function tile(label: string) {
  const span = screen.getAllByText(label).find((element) => element.tagName === 'SPAN' && element.parentElement?.tagName === 'DIV')
  if (!span?.parentElement) throw new Error(`no tile ${label}`)
  return span.parentElement
}

/** The header card: the section around the h1. */
const header = () => screen.getByRole('heading', { level: 1 }).closest('section') as HTMLElement

/** Pretends to be a phone (below md): jsdom's own stub answers "not matching". */
function asPhone() {
  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({
    matches: query === '(max-width: 767px)',
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  return () => {
    window.matchMedia = original
  }
}

const action = (id: number, overrides: Partial<ManagementAction> = {}): ManagementAction => ({
  id,
  action: 'email_changed',
  manager: { name: 'Boss', email: 'boss@example.com' },
  target: { name: 'Steve', type: 'player' },
  old_value: `old${id}@example.com`,
  new_value: `new${id}@example.com`,
  created_at: '2026-11-26T09:00:00Z',
  ...overrides,
})

it('shows the header, the account, the rank and the runes', async () => {
  renderPage()

  await loaded()
  const head = header()
  expect(within(head).getByText('Archmage')).toBeTruthy()
  expect(within(head).getByText('Online')).toBeTruthy()
  expect(within(head).queryByText('Zárolva')).toBeNull()
  expect(within(head).getByRole('link', { name: 'Nyilvános profil' }).getAttribute('href')).toBe('/jatekosok/Steve')
  // No lock button in this phase, and no rank buttons yet (the rune change has its own tests below).
  expect(screen.queryByRole('button', { name: /zárol/i })).toBeNull()
  expect(screen.queryByRole('button', { name: /Rang adása/ })).toBeNull()
  // "← Játékosok" above the header card (owner 2026-12-04, the "vékony fejléc").
  expect(screen.getByRole('link', { name: 'Játékosok' }).getAttribute('href')).toBe(MANAGEMENT_PAGES.players)

  expect(row('Fiók', 'UUID')).toContain(STEVE.uuid)
  expect(row('Fiók', 'E-mail')).toContain('steve@example.com')
  expect(row('Fiók', 'Regisztrált')).toContain('IP: 1.2.3.4')
  expect(row('Fiók', 'Regisztrált')).toContain(budapestDayAndTime(new Date(STEVE.registered_at!)))
  expect(row('Fiók', 'Regisztrált')).not.toContain('·')
  // Yesterday on the server's day: the short day and time, no year (the same year).
  expect(row('Fiók', 'Utolsó belépés')).toContain('nov. 25. 19:30')
  expect(row('Fiók', 'Utolsó belépés')).toContain('IP: 5.6.7.8')

  // The shop rank without its image (the shop sells no such rank here): the group, then until when.
  expect(tile('Vásárolt rang').textContent).toContain('caster')
  expect(tile('Vásárolt rang').textContent).toContain('dec. 26-ig')
  expect(tile('Rúna').textContent).toContain(countFormat.format(12500))

  expect(row('Fiók', '2FA')).toContain('Bekapcsolva')
  // Előzmények asks the Napló on its own.
  expect(await within(card('Előzmények')).findByText('Még nincs előzmény.')).toBeTruthy()
  cleanup()

  // A permanent shop rank, and no shop rank at all.
  renderPage({ ...STEVE, online: false, shop_rank: { ...STEVE.shop_rank!, expires_at: null } })
  await loaded()
  expect(within(header()).getByText('Offline')).toBeTruthy()
  expect(tile('Vásárolt rang').textContent).toContain('Végleges')
  cleanup()

  renderPage({ ...STEVE, shop_rank: null })
  await loaded()
  expect(tile('Vásárolt rang').textContent).toContain('Nincs aktív')
})

it('an online player shows the Online tag', async () => {
  renderPage()

  await loaded()
  const online = within(header()).getByText('Online')
  expect(online.className).toContain('text-ok')
  expect(online.querySelector('[aria-hidden="true"]')?.className).toContain('bg-ok')
  cleanup()

  renderPage({ ...STEVE, online: false })
  await loaded()
  const offline = within(header()).getByText('Offline')
  expect(offline.className).toContain('text-soft')
  expect(offline.querySelector('[aria-hidden="true"]')).toBeTruthy()
  expect(within(header()).queryByText('Online')).toBeNull()
})

it('the header shows the rank as its prefix image after a muted Csoport label', async () => {
  renderPage(
    { ...STEVE, rank: { group: 'caster', name: 'Caster', color: '#33CCFF', expires_at: null } },
    { 'GET /ranks': () => ({ status: 200, data: { data: [shopRank('caster', 'Caster', '/rank_icons/caster.png')] } }) },
  )

  await loaded()
  const image = await within(header()).findByRole('img', { name: 'Caster' })
  expect(image.getAttribute('src')).toBe('/rank_icons/caster.png')
  const label = within(header()).getByText('Csoport')
  expect(label.className).toContain('text-muted-foreground')
  expect(label.className).toContain('text-[13px]')
  expect(label.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

it("the default group is the neutral Játékos tag", async () => {
  renderPage({ ...STEVE, rank: { group: 'default', name: 'Játékos', color: '#AAAAAA', expires_at: null } })

  await loaded()
  const tag = within(header()).getByText('Játékos')
  expect(tag.className).toContain('text-soft')
  expect(tag.getAttribute('style')).toBeNull()
})

it("today's last login says Ma", async () => {
  renderPage({ ...STEVE, last_login_at: '2026-11-26T11:41:00Z' })

  await loaded()
  expect(row('Fiók', 'Utolsó belépés')).toContain('Ma 12:41')
  expect(row('Fiók', 'Utolsó belépés')).toContain('IP: 5.6.7.8')
})

it('a missing e-mail, IP or login shows the dash', async () => {
  renderPage(BARE)

  await loaded('Fresh')
  expect(row('Fiók', 'E-mail')).toContain('—')
  expect(row('Fiók', 'E-mail')).toContain('(nincs)')
  expect(row('Fiók', 'Regisztrált')).toContain('IP: —')
  expect(row('Fiók', 'Utolsó belépés')).not.toMatch(/\d/)
  expect(row('Fiók', 'Utolsó belépés')).toContain('Még nem lépett be')
})

it('the copy button copies the uuid', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  renderPage()

  await loaded()
  fireEvent.click(within(card('Fiók')).getByRole('button', { name: 'UUID másolása' }))
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('UUID kimásolva.'))
  expect(writeText).toHaveBeenCalledWith(STEVE.uuid)

  // A refusal (no permission, no clipboard) says so.
  writeText.mockRejectedValueOnce(new Error('denied'))
  fireEvent.click(within(card('Fiók')).getByRole('button', { name: 'UUID másolása' }))
  await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('A másolás nem sikerült.'))
})

it('changing the e-mail asks first and then shows the new address', async () => {
  let body: unknown
  const { invalidate } = renderPage(STEVE, {
    'PUT /management/players/Steve/email': (config) => {
      body = JSON.parse(config.data as string)
      return ok({ ...STEVE, email: 'new@example.com' })
    },
  })

  await loaded()
  expect(screen.queryByRole('textbox', { name: 'Új e-mail cím' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Új e-mail cím' }), { target: { value: ' New@Example.com ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))

  const confirm = await screen.findByRole('alertdialog')
  expect(within(confirm).getByText('Biztosan átírod az e-mail címet?')).toBeTruthy()
  expect(confirm.textContent).toContain('Steve: steve@example.com → new@example.com')
  fireEvent.click(within(confirm).getByRole('button', { name: 'Átírás' }))

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('E-mail cím átírva.'))
  expect(body).toEqual({ email: 'new@example.com' })
  await waitFor(() => expect(row('Fiók', 'E-mail')).toContain('new@example.com'))
  expect(screen.queryByRole('textbox', { name: 'Új e-mail cím' })).toBeNull()
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'players', 'list'] })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'overview'] })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'actions'] })
})

it('a refused e-mail shows under the field', async () => {
  renderPage(STEVE, {
    'PUT /management/players/Steve/email': () => ({
      status: 422,
      data: { message: 'Ez az e-mail cím már foglalt.', code: 'validation_failed', errors: { email: ['Ez az e-mail cím már foglalt.'] } },
    }),
  })

  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
  // Mentés with nothing typed asks nothing.
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Add meg az új e-mail címet.')
  expect(screen.queryByRole('alertdialog')).toBeNull()

  const field = screen.getByRole('textbox', { name: 'Új e-mail cím' })
  fireEvent.change(field, { target: { value: 'alex@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Átírás' }))

  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Ez az e-mail cím már foglalt.'))
  expect(field.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
  expect(toastMock.success).not.toHaveBeenCalled()
  expect(row('Fiók', 'E-mail')).toContain('steve@example.com')

  // Mégse closes the field and gives the keyboard back to Módosítás.
  fireEvent.click(within(card('Fiók')).getByRole('button', { name: 'Mégse' }))
  expect(screen.queryByRole('textbox', { name: 'Új e-mail cím' })).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
})

it('Escape in the e-mail field closes it and focuses Módosítás', async () => {
  renderPage()

  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
  const field = screen.getByRole('textbox', { name: 'Új e-mail cím' })
  fireEvent.change(field, { target: { value: 'typed@example.com' } })
  field.focus()
  fireEvent.keyDown(field, { key: 'Escape' })

  expect(screen.queryByRole('textbox', { name: 'Új e-mail cím' })).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
  // Opened again, the field is back at the saved (empty) value.
  fireEvent.click(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
  expect((screen.getByRole('textbox', { name: 'Új e-mail cím' }) as HTMLInputElement).value).toBe('')
})

it('opening the e-mail form scrolls it into view', async () => {
  const scrollIntoView = vi.fn()
  const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')
  Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true, writable: true })
  try {
    renderPage()

    await loaded()
    expect(scrollIntoView).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Módosítás: e-mail' }))

    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
    expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByRole('textbox', { name: 'Új e-mail cím' }).closest('form'))
  } finally {
    if (original) Object.defineProperty(Element.prototype, 'scrollIntoView', original)
    else delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
  }
})

it('Escape while the e-mail confirmation is open closes only the dialog', async () => {
  renderPage()

  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Új e-mail cím' }), { target: { value: 'new@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  const confirm = await screen.findByRole('alertdialog')

  fireEvent.keyDown(within(confirm).getByRole('button', { name: 'Átírás' }), { key: 'Escape' })

  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect((screen.getByRole('textbox', { name: 'Új e-mail cím' }) as HTMLInputElement).value).toBe('new@example.com')
})

it('the confirm button sends once on a double click', async () => {
  const { calls } = renderPage(STEVE, { 'PUT /management/players/Steve/email': pending })

  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Új e-mail cím' }), { target: { value: 'new@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  const button = within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Átírás' })
  fireEvent.click(button)
  fireEvent.click(button)

  await waitFor(() => expect(button.textContent).toBe('Átírás…'))
  expect((button as HTMLButtonElement).disabled).toBe(true)
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(calls.filter((call) => call === 'PUT /management/players/Steve/email')).toHaveLength(1)
})

it('switching 2FA off asks first', async () => {
  const { calls } = renderPage(STEVE, {
    'DELETE /management/players/Steve/two-factor': () => ok({ ...STEVE, two_factor_enabled: false }),
  })

  await loaded()
  fireEvent.click(within(card('Fiók')).getByRole('button', { name: 'Kikapcsolás' }))
  const confirm = await screen.findByRole('alertdialog')
  expect(within(confirm).getByText('Biztosan kikapcsolod Steve 2FA-ját?')).toBeTruthy()
  expect(calls).not.toContain('DELETE /management/players/Steve/two-factor')
  fireEvent.click(within(confirm).getByRole('button', { name: 'Kikapcsolás' }))

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('2FA kikapcsolva.'))
  expect(calls).toContain('DELETE /management/players/Steve/two-factor')
  await waitFor(() => expect(row('Fiók', '2FA')).toContain('Kikapcsolva'))
  // Off: there is nothing to switch off.
  expect(within(card('Fiók')).queryByRole('button', { name: 'Kikapcsolás' })).toBeNull()
  cleanup()

  renderPage(BARE)
  await loaded('Fresh')
  expect(row('Fiók', '2FA')).toContain('Kikapcsolva')
  expect(screen.queryByRole('button', { name: 'Kikapcsolás' })).toBeNull()
})

it('the 2FA row keeps Kikapcsolás when 2FA is on', async () => {
  const { calls } = renderPage(STEVE, { 'DELETE /management/players/Steve/two-factor': pending })

  await loaded()
  const status = within(card('Fiók')).getByText('Bekapcsolva')
  expect(status.className).toContain('text-ok')
  fireEvent.click(within(card('Fiók')).getByRole('button', { name: 'Kikapcsolás' }))
  const button = within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Kikapcsolás' })
  fireEvent.click(button)
  fireEvent.click(button)

  await waitFor(() => expect(button.textContent).toBe('Kikapcsolás…'))
  expect((button as HTMLButtonElement).disabled).toBe(true)
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(calls.filter((call) => call === 'DELETE /management/players/Steve/two-factor')).toHaveLength(1)
})

it("a manager's account has both buttons disabled and no explanation", async () => {
  renderPage({ ...STEVE, protected: true })

  await loaded()
  expect((screen.getByRole('button', { name: 'Módosítás: e-mail' }) as HTMLButtonElement).disabled).toBe(true)
  expect((within(card('Fiók')).getByRole('button', { name: 'Kikapcsolás' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.queryByText(/manager fiók/i)).toBeNull()
  // Reading stays open: the uuid can still be copied.
  expect((screen.getByRole('button', { name: 'UUID másolása' }) as HTMLButtonElement).disabled).toBe(false)
})

it('the lock banner shows only for a locked account', async () => {
  renderPage()

  await loaded()
  expect(header().textContent).not.toContain('Zárolta')
  expect(screen.queryByRole('heading', { name: 'Zárolás' })).toBeNull()
  cleanup()

  renderPage({
    ...STEVE,
    locked: true,
    lock: { reason: 'Csalás', locked_by: 'Admin', locked_at: '2026-11-20T10:00:00Z' },
  })
  await loaded()
  expect(within(header()).getByText('Zárolva')).toBeTruthy()
  // The lock lives in the header now: no Zárolás card.
  expect(screen.queryByRole('heading', { name: 'Zárolás' })).toBeNull()
  expect(header().textContent).toContain('Csalás')
  expect(header().textContent).toContain('Admin')
  expect(header().textContent).toContain('2026')
})

it('the lock banner shows the reason, who and when', async () => {
  renderPage({
    ...STEVE,
    locked: true,
    lock: { reason: 'Csalás', locked_by: 'Admin', locked_at: '2026-11-20T10:00:00Z' },
  })

  await loaded()
  const zarolva = within(header()).getByText('Zárolva')
  expect(zarolva.className).toContain('text-danger')
  expect(within(header()).getByText('Csalás')).toBeTruthy()
  expect(within(header()).getByText(`Zárolta: Admin · ${budapestDayAndTime(new Date('2026-11-20T10:00:00Z'))}`)).toBeTruthy()
  cleanup()

  // A lock without a reason: "Zárolva" is the banner's first line.
  renderPage({ ...STEVE, locked: true, lock: { reason: null, locked_by: 'Admin', locked_at: '2026-11-20T10:00:00Z' } })
  await loaded()
  expect(within(header()).getAllByText('Zárolva')).toHaveLength(2)
  expect(header().textContent).toContain('Zárolta: Admin')
})

describe('Büntetések', () => {
  const PUNISHMENTS: ManagementPlayerResponse['punishments'] = [
    { kind: 'ban', active: true, reason: 'Hack kliens', issued_by: 'Admin', issued_at: '2026-11-20T10:00:00Z', until: null },
    {
      kind: 'mute',
      active: false,
      reason: 'Káromkodás',
      issued_by: 'Konzol',
      issued_at: '2026-10-01T10:00:00Z',
      until: '2026-10-02T10:00:00Z',
    },
  ]

  it('lists punishments with the active one marked', async () => {
    renderPage({ ...STEVE, punishments: PUNISHMENTS })

    await loaded()
    const punishments = card('Büntetések')
    const [head, ...rows] = within(punishments).getAllByRole('row')
    expect(within(head).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Típus',
      'Indok',
      'Kiosztotta',
      'Időpont',
      'Lejárat',
      'Állapot',
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0].textContent).toContain('Kitiltás')
    expect(rows[0].textContent).toContain('Aktív')
    expect(rows[0].textContent).toContain('Hack kliens')
    expect(rows[0].textContent).toContain('Admin')
    expect(rows[0].textContent).toContain('Végleges')
    expect(rows[0].textContent).toContain(budapestDayAndTime(new Date('2026-11-20T10:00:00Z')))
    expect(within(rows[0]).getByText('Aktív').className).toContain('text-danger')
    expect(rows[1].textContent).toContain('Némítás')
    expect(rows[1].textContent).not.toContain('Aktív')
    expect(within(rows[1]).getByText('Lejárt').className).toContain('text-soft')
    expect(rows[1].textContent).toContain('Káromkodás')
    expect(rows[1].textContent).toContain('Konzol')
    expect(rows[1].textContent).not.toContain('Végleges')
    expect(rows[1].textContent).toContain(budapestDayAndTime(new Date('2026-10-02T10:00:00Z')))
    // The issuer's head before the name; the console has none.
    expect(within(rows[0]).getAllByRole('cell')[2].querySelector('img')).toBeTruthy()
    expect(within(rows[1]).getAllByRole('cell')[2].querySelector('img')).toBeNull()

    // The tile: the count and how many are in force.
    expect(tile('Büntetések').textContent).toContain('2')
    expect(tile('Büntetések').textContent).toContain('1 aktív')
  })

  it('the tile leads to the card: a link that focuses it without a history entry', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    renderPage({ ...STEVE, punishments: PUNISHMENTS })

    await loaded()
    const link = within(tile('Büntetések')).getByRole('link', { name: 'Büntetések megnyitása' })
    expect(link.getAttribute('href')).toContain('#buntetesek')
    const punishments = card('Büntetések')
    expect(punishments.id).toBe('buntetesek')
    expect(punishments.getAttribute('tabindex')).toBe('-1')

    // The click is cancelled (no fragment navigation) and the card gets the focus.
    expect(fireEvent.click(link)).toBe(false)
    expect(document.activeElement).toBe(punishments)
    expect(scroll).toHaveBeenCalled()
    scroll.mockRestore()
  })

  it('the card stops below the phone bar when the link scrolls to it', async () => {
    renderPage({ ...STEVE, punishments: PUNISHMENTS })

    await loaded()
    // Below md the sticky PhoneBar (4rem + its border) covers the top of the page: scrolled to `start`, a tall card's
    // title landed under it (browser pass, Task 13). jsdom has no layout, so the class is the only unit check.
    expect(card('Büntetések').className).toContain('max-md:scroll-mt-20')
  })

  it('the card stands above Fiók and Előzmények', async () => {
    renderPage({ ...STEVE, punishments: PUNISHMENTS })

    await loaded()
    const isBefore = (first: Element, second: Element) =>
      Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(isBefore(card('Büntetések'), card('Fiók'))).toBe(true)
    expect(isBefore(card('Fiók'), card('Előzmények'))).toBe(true)
  })

  it('a player without punishments has no link in the tile', async () => {
    renderPage(STEVE)

    await loaded()
    expect(within(tile('Büntetések')).queryByRole('link')).toBeNull()
  })

  it('a tablet (below lg) gets the stacked rows too', async () => {
    const restore = matchOnly(TABLET)
    try {
      renderPage({ ...STEVE, punishments: PUNISHMENTS })

      await loaded()
      const punishments = card('Büntetések')
      expect(within(punishments).queryByRole('table')).toBeNull()
      expect(within(within(punishments).getByRole('list')).getAllByRole('listitem')).toHaveLength(2)
    } finally {
      restore()
    }
  })

  it('a phone gets stacked rows instead of the table', async () => {
    const restore = asPhone()
    try {
      renderPage({ ...STEVE, punishments: PUNISHMENTS })

      await loaded()
      const punishments = card('Büntetések')
      expect(within(punishments).queryByRole('table')).toBeNull()
      const items = within(within(punishments).getByRole('list')).getAllByRole('listitem')
      expect(items).toHaveLength(2)
      expect(items[0].textContent).toContain('Kitiltás')
      expect(items[0].textContent).toContain('Aktív')
      expect(items[0].textContent).toContain('Hack kliens')
      expect(items[0].textContent).toContain('Kiosztotta: Admin · ')
      expect(items[0].textContent).toContain('Végleges')
      expect(items[1].textContent).toContain('Némítás')
      expect(items[1].textContent).not.toContain('Aktív')
      expect(items[1].textContent).toContain('Lejárt')
      expect(items[1].textContent).toContain('Káromkodás')
      expect(items[1].textContent).toContain('Konzol')
      expect(items[1].textContent).not.toContain('Végleges')
    } finally {
      restore()
    }
  })

  it('the punishments card is absent without punishments and the tile says Nincs', async () => {
    renderPage()

    await loaded()
    expect(screen.queryByRole('heading', { name: 'Büntetések' })).toBeNull()
    expect(tile('Büntetések').textContent).toBe('BüntetésekNincs')
    cleanup()

    // LiteBans could not be read: missing, not none.
    renderPage({ ...STEVE, punishments: null, unavailable: ['punishments'] })
    await loaded()
    expect(screen.queryByRole('heading', { name: 'Büntetések' })).toBeNull()
    const punishments = tile('Büntetések')
    expect(punishments.textContent).toContain('—')
    expect(punishments.textContent).toContain('(most nem érhető el)')
    expect(punishments.textContent).not.toContain('Nincs')
  })
})

describe('Fiókok azonos IP-ről', () => {
  it('the same-IP tile opens the popup and its rows link to the players', async () => {
    renderPage({ ...STEVE, same_ip_accounts: [{ name: 'Alex' }, { name: 'Notch' }] })

    await loaded()
    expect(tile('Fiókok azonos IP-ről').textContent).toContain('2 fiók')
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Azonos IP-ről használt fiókok megnyitása' }))

    const popup = await screen.findByRole('dialog', { name: 'Fiókok azonos IP-ről' })
    expect(within(popup).getByText('2')).toBeTruthy()
    const links = within(popup).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Alex', 'Notch'])
    expect(links[0].getAttribute('href')).toBe(managementPlayerPage('Alex'))
    expect(within(popup).getByRole('button', { name: 'Bezárás' })).toBeTruthy()

    // Following a row closes the popup.
    fireEvent.click(links[0])
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('twenty same-IP accounts read 20+', async () => {
    const accounts = Array.from({ length: 20 }, (_, index) => ({ name: `Alt${index}` }))
    renderPage({ ...STEVE, same_ip_accounts: accounts })

    await loaded()
    expect(tile('Fiókok azonos IP-ről').textContent).toContain('20+ fiók')
    fireEvent.click(screen.getByRole('button', { name: 'Azonos IP-ről használt fiókok megnyitása' }))
    const popup = await screen.findByRole('dialog', { name: 'Fiókok azonos IP-ről' })
    expect(within(popup).getAllByRole('link')).toHaveLength(20)
    expect(within(popup).getByText('20+')).toBeTruthy()
  })

  it('says when there is none', async () => {
    renderPage()

    await loaded()
    expect(tile('Fiókok azonos IP-ről').textContent).toBe('Fiókok azonos IP-rőlNincs')
    expect(screen.queryByRole('button', { name: 'Azonos IP-ről használt fiókok megnyitása' })).toBeNull()
  })
})

it('the rank tile shows the rank\'s image and until when', async () => {
  renderPage(STEVE, {
    'GET /ranks': () => ({ status: 200, data: { data: [shopRank('caster', 'Caster', '/rank_icons/caster.png')] } }),
  })

  await loaded()
  const rank = tile('Vásárolt rang')
  const image = await within(rank).findByRole('img', { name: 'Caster' })
  expect(image.getAttribute('src')).toBe('/rank_icons/caster.png')
  expect(rank.textContent).toContain('dec. 26-ig')
  cleanup()

  // Another year than the server's: the year in front.
  renderPage({ ...STEVE, shop_rank: { ...STEVE.shop_rank!, expires_at: '2027-01-05T12:00:00Z' } })
  await loaded()
  expect(tile('Vásárolt rang').textContent).toContain('2027. jan. 5-ig')
})

it('Előzmények loads more with Több', async () => {
  const asked: unknown[] = []
  renderPage(STEVE, {
    'GET /management/actions': (config) => {
      asked.push(config.params)
      return config.params?.cursor === 'next-1'
        ? { status: 200, data: { data: [action(1)], meta: { next_cursor: null } } }
        : {
            status: 200,
            data: {
              data: [action(3, { action: 'two_factor_disabled', old_value: null, new_value: null }), action(2)],
              meta: { next_cursor: 'next-1' },
            },
          }
    },
  })

  await loaded()
  const history = card('Előzmények')
  const list = await within(history).findByRole('list', { name: 'Előzmények' })
  const items = within(list).getAllByRole('listitem')
  expect(items).toHaveLength(2)
  expect(items[0].textContent).toContain('Boss')
  expect(items[0].textContent).toContain('2FA kikapcsolás')
  // Today on the server's day; the player's own page leaves the target out.
  expect(items[0].textContent).toContain('Ma 10:00')
  expect(within(items[0]).queryByRole('link', { name: 'Steve' })).toBeNull()
  expect(items[1].textContent).toContain('E-mail csere')
  expect(items[1].textContent).toContain('old2@example.com → new2@example.com')

  fireEvent.click(within(history).getByRole('button', { name: 'Több' }))
  await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3))
  expect(asked).toEqual([{ player: 'Steve' }, { player: 'Steve', cursor: 'next-1' }])
  expect(within(history).queryByRole('button', { name: 'Több' })).toBeNull()
})

it('an unknown player says so with a way back', async () => {
  renderPage(STEVE, {
    'GET /management/players/Steve': () => ({ status: 404, data: { message: 'Nincs ilyen játékos.', code: 'players.not_found' } }),
  })

  expect(await screen.findByText('Nincs ilyen játékos.')).toBeTruthy()
  fireEvent.click(screen.getByRole('link', { name: 'Vissza a játékosokhoz' }))
  expect(await screen.findByRole('heading', { name: 'Játékosok listája' })).toBeTruthy()
})

it('a failed load shows the failure', async () => {
  renderPage(STEVE, { 'GET /management/players/Steve': () => ({ status: 500 }) })

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('Nem sikerült betölteni a játékost.')
  expect(alert.textContent).not.toContain('később')
  expect(screen.getByRole('button', { name: 'Újrapróbálás' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Fiók' })).toBeNull()
  cleanup()

  // An answer the page cannot read is no ApiError: the same sentence.
  renderPage(STEVE, { 'GET /management/players/Steve': () => ({ status: 200, data: {} }) })
  expect((await screen.findByRole('alert')).textContent).toBe('Nem sikerült betölteni a játékost.')
})

it('the runes show the dash when RunePoints gave nothing', async () => {
  renderPage({ ...STEVE, runes: null, unavailable: ['runes'] })

  await loaded()
  expect(tile('Rúna').textContent).toContain('—')
  expect(tile('Rúna').textContent).toContain('(most nem érhető el)')
})

describe('Rúna módosítása', () => {
  const RUNES = 'POST /management/players/Steve/runes'

  /** Opens the popup from the Rúna tile's pen. */
  async function openPopup() {
    await loaded()
    fireEvent.click(within(tile('Rúna')).getByRole('button', { name: 'Rúna módosítása' }))
    return screen.findByRole('dialog', { name: 'Rúna módosítása' })
  }

  /** Types the amount and the reason into the popup. */
  function fill(popup: HTMLElement, amount: string, reason: string) {
    fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: amount } })
    fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: reason } })
  }

  /** The text a field points at with aria-describedby (its error line). */
  function describedBy(field: HTMLElement) {
    const ids = field.getAttribute('aria-describedby')?.split(' ') ?? []
    return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
  }

  it('the Rúna tile opens the change popup', async () => {
    renderPage()

    expect(screen.queryByRole('dialog')).toBeNull()
    const popup = await openPopup()
    expect(popup.textContent).toContain('Steve')
    // Jóváírás is chosen first; only the two relative changes, never an absolute value.
    expect((within(popup).getByRole('radio', { name: 'Jóváírás' }) as HTMLInputElement).checked).toBe(true)
    expect((within(popup).getByRole('radio', { name: 'Levonás' }) as HTMLInputElement).checked).toBe(false)
    expect(within(popup).getAllByRole('radio')).toHaveLength(2)
    expect(within(popup).getAllByRole('textbox')).toHaveLength(2)
    const amount = within(popup).getByRole('textbox', { name: 'Összeg' })
    expect(amount.getAttribute('inputmode')).toBe('numeric')
    expect(within(popup).getByText('rúna')).toBeTruthy()
    expect(within(popup).getByText('0/200')).toBeTruthy()
    expect(within(popup).getByRole('button', { name: 'Tovább' })).toBeTruthy()
    expect(within(popup).getByRole('button', { name: 'Bezárás' })).toBeTruthy()

    // Mégse closes it, with nothing sent.
    fireEvent.click(within(popup).getByRole('button', { name: 'Mégse' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('a credit sends the amount and the reason and shows the new balance', async () => {
    let body: unknown
    const { calls, invalidate } = renderPage(STEVE, {
      [RUNES]: (config) => {
        body = JSON.parse(config.data as string)
        return ok({ ...STEVE, runes: 13000 })
      },
    })

    const popup = await openPopup()
    fill(popup, '500', '  Event nyeremény ')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))

    const confirm = await screen.findByRole('alertdialog')
    expect(within(confirm).getByText('Biztosan módosítod a rúnákat?')).toBeTruthy()
    expect(confirm.textContent).toContain('Steve: +500 rúna')
    expect(confirm.textContent).toContain('Indok: Event nyeremény')
    // Both lines are the confirm's description, so a screen reader reads the reason too.
    expect(describedBy(confirm)).toContain('Steve: +500 rúna')
    expect(describedBy(confirm)).toContain('Indok: Event nyeremény')
    expect(calls).not.toContain(RUNES)
    fireEvent.click(within(confirm).getByRole('button', { name: 'Jóváírás' }))

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rúnák módosítva.'))
    expect(body).toEqual({ change: 'credit', amount: 500, reason: 'Event nyeremény' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(tile('Rúna').textContent).toBe(`Rúna${countFormat.format(13000)}`))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'actions'] })
  })

  it('a debit asks with a minus and the Levonás button', async () => {
    let body: unknown
    renderPage(STEVE, {
      [RUNES]: (config) => {
        body = JSON.parse(config.data as string)
        return ok({ ...STEVE, runes: 500 })
      },
    })

    const popup = await openPopup()
    fireEvent.click(within(popup).getByRole('radio', { name: 'Levonás' }))
    expect((within(popup).getByRole('radio', { name: 'Levonás' }) as HTMLInputElement).checked).toBe(true)
    fill(popup, '12000', 'Visszatérítés')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))

    const confirm = await screen.findByRole('alertdialog')
    expect(confirm.textContent).toContain(`Steve: -${countFormat.format(12000)} rúna`)
    expect(confirm.textContent).toContain('Indok: Visszatérítés')
    expect(within(confirm).queryByRole('button', { name: 'Jóváírás' })).toBeNull()
    const levonas = within(confirm).getByRole('button', { name: 'Levonás' })
    expect(levonas.className).toContain('text-danger')
    fireEvent.click(levonas)

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rúnák módosítva.'))
    expect(body).toEqual({ change: 'debit', amount: 12000, reason: 'Visszatérítés' })
    // The exact tile text: the start balance "12 500" contains "500" too.
    await waitFor(() => expect(tile('Rúna').textContent).toBe(`Rúna${countFormat.format(500)}`))
  })

  it('a credit confirm shows the balance before and after as its third line', async () => {
    renderPage()

    const popup = await openPopup()
    fill(popup, '500', 'Event')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))

    const confirm = await screen.findByRole('alertdialog')
    expect(confirm.textContent).toContain(`Egyenleg: ${countFormat.format(12500)} → ${countFormat.format(13000)} rúna`)
    expect(describedBy(confirm)).toContain('Egyenleg:')
  })

  it('the amount field says the balance, and what the typed amount leaves', async () => {
    renderPage()

    const popup = await openPopup()
    const amount = within(popup).getByRole('textbox', { name: 'Összeg' })
    const most = `Most ${countFormat.format(12500)} rúnája van`
    expect(describedBy(amount)).toBe(`${most}.`)
    fill(popup, '500', 'Event')
    expect(describedBy(amount)).toBe(`${most}, utána ${countFormat.format(13000)} lesz.`)
    fireEvent.click(within(popup).getByRole('radio', { name: 'Levonás' }))
    expect(describedBy(amount)).toBe(`${most}, utána ${countFormat.format(12000)} lesz.`)
    // More than there is: no negative balance is promised.
    fill(popup, '20000', 'Event')
    expect(describedBy(amount)).toBe(`${most}.`)
  })

  it('a debit over the balance is refused in the browser, with no confirm and no request', async () => {
    const { calls } = renderPage()

    const popup = await openPopup()
    fireEvent.click(within(popup).getByRole('radio', { name: 'Levonás' }))
    fill(popup, '20000', 'Teszt')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))

    const amount = within(popup).getByRole('textbox', { name: 'Összeg' })
    await waitFor(() => expect(describedBy(amount)).toBe(`Most ${countFormat.format(12500)} rúnája van. Nincs ennyi rúnája.`))
    expect(amount.getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(calls).not.toContain(RUNES)
  })

  it('a debit equal to the balance is allowed and results in 0', async () => {
    renderPage()

    const popup = await openPopup()
    fireEvent.click(within(popup).getByRole('radio', { name: 'Levonás' }))
    fill(popup, '12 500', 'Mindent le')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))

    const confirm = await screen.findByRole('alertdialog')
    expect(confirm.textContent).toContain(`Egyenleg: ${countFormat.format(12500)} → 0 rúna`)
  })

  it('without a known balance there is no Egyenleg line and any debit opens the confirm', async () => {
    let balance: number | null = 12500
    renderPage(STEVE, {
      'GET /management/players/Steve': () => ok({ ...STEVE, runes: balance }),
      [RUNES]: () => {
        // The change fails and RunePoints cannot be read afterwards: the popup stays open over a null balance.
        balance = null
        return { status: 409, data: { message: 'Nincs ennyi rúnája.', code: 'management.not_enough_runes' } }
      },
    })

    const popup = await openPopup()
    fill(popup, '500', 'Event')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(tile('Rúna').textContent).toContain('—'))

    fireEvent.click(within(popup).getByRole('radio', { name: 'Levonás' }))
    fill(popup, '1000000', 'Teszt')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))

    const confirm = await screen.findByRole('alertdialog')
    expect(confirm.textContent).toContain(`-${countFormat.format(1000000)} rúna`)
    expect(confirm.textContent).not.toContain('Egyenleg')
  })

  it('a debit the server refuses shows Nincs ennyi rúnája. under the amount', async () => {
    renderPage(STEVE, {
      [RUNES]: () => ({ status: 409, data: { message: 'Nincs ennyi rúnája.', code: 'management.not_enough_runes' } }),
    })

    const popup = await openPopup()
    fireEvent.click(within(popup).getByRole('radio', { name: 'Levonás' }))
    fill(popup, '10000', 'Teszt')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Levonás' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    // The popup stays open with what was typed, the refusal under Összeg.
    const amount = within(screen.getByRole('dialog', { name: 'Rúna módosítása' })).getByRole('textbox', { name: 'Összeg' })
    await waitFor(() => expect(describedBy(amount)).toBe(`Most ${countFormat.format(12500)} rúnája van. Nincs ennyi rúnája.`))
    expect(amount.getAttribute('aria-invalid')).toBe('true')
    expect((amount as HTMLInputElement).value).toBe('10000')
    expect(toastMock.success).not.toHaveBeenCalled()
    expect(tile('Rúna').textContent).toContain(countFormat.format(12500))
  })

  it('a refused field shows under it and any other failure in the popup', async () => {
    let reply: Reply = {
      status: 422,
      data: { message: 'Az indok túl hosszú.', code: 'validation_failed', errors: { reason: ['Az indok túl hosszú.'] } },
    }
    renderPage(STEVE, { [RUNES]: () => reply })

    const popup = await openPopup()
    fill(popup, '500', 'Event')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    const reason = within(screen.getByRole('dialog', { name: 'Rúna módosítása' })).getByRole('textbox', { name: 'Indok' })
    await waitFor(() => expect(describedBy(reason)).toContain('Az indok túl hosszú.'))
    expect(reason.getAttribute('aria-invalid')).toBe('true')

    // A manager's account (refused by the backend) or any other failure: the popup's own line.
    reply = { status: 403, data: { message: 'Manager fiókja nem módosítható.', code: 'management.protected_account' } }
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(await within(screen.getByRole('dialog', { name: 'Rúna módosítása' })).findByText('Manager fiókja nem módosítható.')).toBeTruthy()
    expect(toastMock.success).not.toHaveBeenCalled()
  })

  it('a failed change asks the player and the Napló again, so the tile shows the balance as it is', async () => {
    let balance = 12500
    const { invalidate } = renderPage(STEVE, {
      'GET /management/players/Steve': () => ok({ ...STEVE, runes: balance }),
      [RUNES]: () => {
        // The game changed the balance meanwhile: the refusal's refetch must show it.
        balance = 9000
        return { status: 409, data: { message: 'Nincs ennyi rúnája.', code: 'management.not_enough_runes' } }
      },
    })

    const popup = await openPopup()
    fireEvent.click(within(popup).getByRole('radio', { name: 'Levonás' }))
    fill(popup, '10000', 'Teszt')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Levonás' }))

    await waitFor(() => expect(tile('Rúna').textContent).toBe(`Rúna${countFormat.format(9000)}`))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'player', 'steve'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'actions'] })
    // The popup stays open with what was typed.
    expect(screen.getByRole('dialog', { name: 'Rúna módosítása' })).toBeTruthy()
  })

  /** A request that got no answer: the change may have landed, so the popup says to look before sending it again. */
  const UNKNOWN = 'Nem biztos, hogy a módosítás megtörtént. Nézd meg az egyenleget és a Naplót, mielőtt újra próbálod.'

  it.each([
    ['a timeout', AxiosError.ETIMEDOUT],
    ['a dropped connection', AxiosError.ERR_NETWORK],
  ])('%s says the change may have landed and shows the fresh balance', async (_case, code) => {
    let balance = 12500
    renderPage(STEVE, {
      'GET /management/players/Steve': () => ok({ ...STEVE, runes: balance }),
      [RUNES]: (config) => {
        // The backend committed, but the answer never arrived.
        balance = 13000
        throw new AxiosError('lost', code, config)
      },
    })

    const popup = await openPopup()
    fill(popup, '500', 'Event')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(await within(screen.getByRole('dialog', { name: 'Rúna módosítása' })).findByText(UNKNOWN)).toBeTruthy()
    await waitFor(() => expect(tile('Rúna').textContent).toBe(`Rúna${countFormat.format(13000)}`))
    expect(toastMock.success).not.toHaveBeenCalled()
  })

  it('a lost answer keeps the popup and its text when the refetch fails too', async () => {
    let down = false
    let refetchFailed = false
    renderPage(STEVE, {
      'GET /management/players/Steve': (config) => {
        if (!down) return ok(STEVE)
        refetchFailed = true
        throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
      },
      [RUNES]: (config) => {
        down = true
        throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
      },
    })

    const popup = await openPopup()
    fill(popup, '500', 'Event')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(await within(screen.getByRole('dialog', { name: 'Rúna módosítása' })).findByText(UNKNOWN)).toBeTruthy()
    // The page keeps its last answer: the failed refetch does not swap it for the failure view.
    await waitFor(() => expect(refetchFailed).toBe(true))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.getByRole('dialog', { name: 'Rúna módosítása' })).toBeTruthy()
    expect(within(screen.getByRole('dialog', { name: 'Rúna módosítása' })).getByText(UNKNOWN)).toBeTruthy()
    expect(tile('Rúna').textContent).toBe(`Rúna${countFormat.format(12500)}`)
  })

  it('the amount is refused outside 1..1 000 000 without a request', async () => {
    const { calls } = renderPage(STEVE, { [RUNES]: pending })

    const popup = await openPopup()
    const amount = within(popup).getByRole('textbox', { name: 'Összeg' })
    for (const value of ['', '0', '1000001', '1 000 001', '1.5', '1,5', '-5', '1e3', '12a']) {
      fill(popup, value, 'Event')
      fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
      await waitFor(() => expect(describedBy(amount)).toBe(`Most ${countFormat.format(12500)} rúnája van. Az összeg 1 és 1 000 000 közötti egész szám legyen.`))
      expect(amount.getAttribute('aria-invalid')).toBe('true')
      expect(screen.queryByRole('alertdialog')).toBeNull()
    }
    expect(calls).not.toContain(RUNES)

    // The edges are fine.
    fill(popup, '1000000', 'Event')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    expect((await screen.findByRole('alertdialog')).textContent).toContain(`Steve: +${countFormat.format(1000000)} rúna`)
    expect(calls).not.toContain(RUNES)
  })

  // The site's own number format: "12 000" typed, or copied from the Rúna tile (countFormat's no-break spaces).
  it.each([
    ['typed with spaces', '12 000'],
    ['copied from the tile', countFormat.format(12000)],
    ['with a no-break space', '12\u00A0000'],
    ['with a narrow no-break space', '12\u202F000'],
    ['at the top edge, padded', ' 1 000 000 '],
  ])('an amount %s is taken as a number', async (_case, typed) => {
    let body: { amount?: unknown } = {}
    renderPage(STEVE, {
      [RUNES]: (config) => {
        body = JSON.parse(config.data as string)
        return ok({ ...STEVE, runes: 24500 })
      },
    })

    const popup = await openPopup()
    fill(popup, typed, 'Event')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rúnák módosítva.'))
    expect(body.amount).toBe(typed.trim() === '1 000 000' ? 1_000_000 : 12000)
  })

  it('the reason is required and capped at 200', async () => {
    const { calls } = renderPage(STEVE, { [RUNES]: pending })

    const popup = await openPopup()
    const reason = within(popup).getByRole('textbox', { name: 'Indok' })
    fill(popup, '500', '   ')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    await waitFor(() => expect(describedBy(reason)).toContain('Írd be az indokot.'))
    expect(reason.getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByRole('alertdialog')).toBeNull()

    fill(popup, '500', 'a'.repeat(201))
    expect(within(popup).getByText('201/200')).toBeTruthy()
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    await waitFor(() => expect(describedBy(reason)).toContain('Az indok legfeljebb 200 karakter lehet.'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(calls).not.toContain(RUNES)

    fill(popup, '500', 'a'.repeat(200))
    expect(within(popup).getByText('200/200')).toBeTruthy()
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    expect(await screen.findByRole('alertdialog')).toBeTruthy()
  })

  it('the confirm button sends once on a double click', async () => {
    const { calls } = renderPage(STEVE, { [RUNES]: pending })

    const popup = await openPopup()
    fill(popup, '500', 'Event nyeremény')
    fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
    const button = within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' })
    fireEvent.click(button)
    fireEvent.click(button)

    await waitFor(() => expect(button.textContent).toBe('Jóváírás…'))
    expect((button as HTMLButtonElement).disabled).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(calls.filter((call) => call === RUNES)).toHaveLength(1)
  })

  it("a manager's account has the rune button disabled and no explanation", async () => {
    renderPage({ ...STEVE, protected: true })

    await loaded()
    const button = within(tile('Rúna')).getByRole('button', { name: 'Rúna módosítása' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(tile('Rúna').textContent).toBe(`Rúna${countFormat.format(12500)}`)
    expect(screen.queryByText(/manager/i)).toBeNull()
  })

  it('there is no rune button while RunePoints cannot be read', async () => {
    renderPage({ ...STEVE, runes: null, unavailable: ['runes'] })

    await loaded()
    expect(screen.queryByRole('button', { name: 'Rúna módosítása' })).toBeNull()
  })

  it("the Előzmények card shows the change's value", async () => {
    renderPage(STEVE, {
      'GET /management/actions': () => ({
        status: 200,
        data: {
          data: [action(1, { action: 'runes_changed', old_value: null, new_value: '+500 · Event nyeremény' })],
          meta: { next_cursor: null },
        },
      }),
    })

    await loaded()
    const list = await within(card('Előzmények')).findByRole('list', { name: 'Előzmények' })
    const item = within(list).getByRole('listitem')
    expect(within(item).getByText('Rúna').className).toContain('text-primary')
    expect(within(item).getByText('+500 · Event nyeremény')).toBeTruthy()
  })
})

it('an unreadable rank shows the dash, not Nincs aktív', async () => {
  renderPage({ ...STEVE, rank: null, shop_rank: null, unavailable: ['rank'] })

  await loaded()
  expect(tile('Vásárolt rang').textContent).toContain('—')
  expect(tile('Vásárolt rang').textContent).not.toContain('Nincs aktív')
  expect(header().textContent).toContain('—')
  expect(header().textContent).toContain('(most nem érhető el)')
})
