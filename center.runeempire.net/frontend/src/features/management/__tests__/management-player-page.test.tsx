/**
 * One player's page in Management (redesign 2026-12-01, artboard Player): the header, the read cards (Fiók, Rang és
 * rúna, Előzmények, Biztonság, Zárolás, Büntetések, Fiókok azonos IP-ről), the two staff actions (the e-mail change and
 * switching 2FA off, each confirmed first, both disabled on a manager's account) and the page's own states.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { managementPlayerPage } from '@/features/app/nav'
import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import type { ManagementAction, ManagementPlayer } from '@/features/management/playersApi'
import { GENERIC_ERROR, http } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { installFakeBackend, stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  http.defaults.adapter = originalAdapter
})

const STEVE: ManagementPlayer = {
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

const BARE: ManagementPlayer = {
  ...STEVE,
  name: 'Fresh',
  email: null,
  registered_ip: null,
  last_login_at: null,
  last_ip: null,
  two_factor_enabled: false,
  online: false,
}

const ok = (player: ManagementPlayer): Reply => ({ status: 200, data: { data: player } })
const pending = () => new Promise<Reply>(() => {})
const noActions: Handler = () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } })

function renderPage(player: ManagementPlayer = STEVE, routes: Record<string, Handler> = {}) {
  const calls = installFakeBackend({
    [`GET /management/players/${player.name}`]: () => ok(player),
    'GET /management/actions': noActions,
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

/** The page is in: the cards are there (the loading page has the name as its sr-only h1 already), its name the h1. */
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

/** The header card: the section around the h1. */
const header = () => screen.getByRole('heading', { level: 1 }).closest('section') as HTMLElement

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
  // No lock button in this phase, and no rank / rune buttons yet.
  expect(screen.queryByRole('button', { name: /zárol/i })).toBeNull()
  expect(screen.queryByRole('button', { name: /Rang adása/ })).toBeNull()

  expect(row('Fiók', 'UUID')).toContain(STEVE.uuid)
  expect(row('Fiók', 'E-mail')).toContain('steve@example.com')
  expect(row('Fiók', 'Regisztrált')).toContain('1.2.3.4')
  expect(row('Fiók', 'Utolsó belépés')).toContain('5.6.7.8')

  const shopRank = within(card('Rang és rúna')).getByText('Caster')
  expect(shopRank.style.color).toBeTruthy()
  expect(row('Rang és rúna', 'Vásárolt rang')).toContain('Lejár: 2026.12.26.')
  expect(row('Rang és rúna', 'Rúna')).toContain(countFormat.format(12500))

  expect(row('Biztonság', '2FA')).toContain('Bekapcsolva')
  // Előzmények asks the Napló on its own.
  expect(await within(card('Előzmények')).findByText('Még nincs bejegyzés.')).toBeTruthy()
  cleanup()

  // A permanent shop rank, and no shop rank at all.
  renderPage({ ...STEVE, online: false, shop_rank: { ...STEVE.shop_rank!, expires_at: null } })
  await loaded()
  expect(within(header()).getByText('Offline')).toBeTruthy()
  expect(row('Rang és rúna', 'Vásárolt rang')).toContain('Végleges')
  cleanup()

  renderPage({ ...STEVE, shop_rank: null })
  await loaded()
  expect(row('Rang és rúna', 'Vásárolt rang')).toContain('Nincs aktív')
})

it('a missing e-mail, IP or login shows the dash', async () => {
  renderPage(BARE)

  await loaded('Fresh')
  expect(row('Fiók', 'E-mail')).toContain('—')
  expect(row('Fiók', 'E-mail')).toContain('(nincs)')
  expect(row('Fiók', 'Regisztrált')).toContain('—')
  expect(row('Fiók', 'Utolsó belépés')).not.toMatch(/\d/)
  expect(row('Fiók', 'Utolsó belépés')).toContain('—')
})

it('Másolás copies the uuid', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  renderPage()

  await loaded()
  fireEvent.click(within(card('Fiók')).getByRole('button', { name: 'Másolás' }))
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('UUID kimásolva.'))
  expect(writeText).toHaveBeenCalledWith(STEVE.uuid)

  // A refusal (no permission, no clipboard) says so.
  writeText.mockRejectedValueOnce(new Error('denied'))
  fireEvent.click(within(card('Fiók')).getByRole('button', { name: 'Másolás' }))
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
  fireEvent.click(within(card('Biztonság')).getByRole('button', { name: 'Kikapcsolás' }))
  const confirm = await screen.findByRole('alertdialog')
  expect(within(confirm).getByText('Biztosan kikapcsolod Steve 2FA-ját?')).toBeTruthy()
  expect(calls).not.toContain('DELETE /management/players/Steve/two-factor')
  fireEvent.click(within(confirm).getByRole('button', { name: 'Kikapcsolás' }))

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('2FA kikapcsolva.'))
  expect(calls).toContain('DELETE /management/players/Steve/two-factor')
  await waitFor(() => expect(row('Biztonság', '2FA')).toContain('Kikapcsolva'))
  // Off: there is nothing to switch off.
  expect(within(card('Biztonság')).queryByRole('button', { name: 'Kikapcsolás' })).toBeNull()
  cleanup()

  renderPage(BARE)
  await loaded('Fresh')
  expect(row('Biztonság', '2FA')).toContain('Kikapcsolva')
  expect(screen.queryByRole('button', { name: 'Kikapcsolás' })).toBeNull()
})

it("a manager's account has both buttons disabled and no explanation", async () => {
  renderPage({ ...STEVE, protected: true })

  await loaded()
  expect((screen.getByRole('button', { name: 'Módosítás: e-mail' }) as HTMLButtonElement).disabled).toBe(true)
  expect((within(card('Biztonság')).getByRole('button', { name: 'Kikapcsolás' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.queryByText(/manager fiók/i)).toBeNull()
  // Reading stays open: the uuid can still be copied.
  expect((screen.getByRole('button', { name: 'Másolás' }) as HTMLButtonElement).disabled).toBe(false)
})

it('the lock card shows only for a locked account', async () => {
  renderPage()

  await loaded()
  expect(screen.queryByRole('heading', { name: 'Zárolás' })).toBeNull()
  cleanup()

  renderPage({
    ...STEVE,
    locked: true,
    lock: { reason: 'Csalás', locked_by: 'Admin', locked_at: '2026-11-20T10:00:00Z' },
  })
  await loaded()
  expect(within(header()).getByText('Zárolva')).toBeTruthy()
  const lock = card('Zárolás')
  expect(lock.textContent).toContain('Csalás')
  expect(lock.textContent).toContain('Admin')
  expect(lock.textContent).toContain('2026')
})

describe('Büntetések', () => {
  it('lists punishments with the active one marked', async () => {
    renderPage({
      ...STEVE,
      punishments: [
        { kind: 'ban', active: true, reason: 'Hack kliens', issued_by: 'Admin', issued_at: '2026-11-20T10:00:00Z', until: null },
        {
          kind: 'mute',
          active: false,
          reason: 'Káromkodás',
          issued_by: 'Konzol',
          issued_at: '2026-10-01T10:00:00Z',
          until: '2026-10-02T10:00:00Z',
        },
      ],
    })

    await loaded()
    const items = within(within(card('Büntetések')).getByRole('list')).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0].textContent).toContain('Kitiltás')
    expect(items[0].textContent).toContain('Aktív')
    expect(items[0].textContent).toContain('Hack kliens')
    expect(items[0].textContent).toContain('Admin')
    expect(items[0].textContent).toContain('Végleges')
    expect(items[1].textContent).toContain('Némítás')
    expect(items[1].textContent).not.toContain('Aktív')
    expect(items[1].textContent).toContain('Káromkodás')
    expect(items[1].textContent).toContain('Konzol')
    expect(items[1].textContent).not.toContain('Végleges')
  })

  it('says when there is none', async () => {
    renderPage()

    await loaded()
    expect(within(card('Büntetések')).getByText('Nincs aktív vagy korábbi büntetése.')).toBeTruthy()
    cleanup()

    // LiteBans could not be read: missing, not none.
    renderPage({ ...STEVE, punishments: null, unavailable: ['punishments'] })
    await loaded()
    const punishments = card('Büntetések')
    expect(punishments.textContent).toContain('—')
    expect(punishments.textContent).toContain('(most nem érhető el)')
    expect(punishments.textContent).not.toContain('Nincs aktív vagy korábbi büntetése.')
  })
})

describe('Fiókok azonos IP-ről', () => {
  it('links the accounts from the same IP', async () => {
    renderPage({ ...STEVE, same_ip_accounts: [{ name: 'Alex' }, { name: 'Notch' }] })

    await loaded()
    const links = within(card('Fiókok azonos IP-ről')).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Alex', 'Notch'])
    expect(links[0].getAttribute('href')).toBe(managementPlayerPage('Alex'))
  })

  it('says when there is none', async () => {
    renderPage()

    await loaded()
    expect(within(card('Fiókok azonos IP-ről')).getByText('Nincs másik fiók ezekről az IP-címekről.')).toBeTruthy()
  })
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
  expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    expect.stringContaining('Boss kikapcsolta Steve 2FA-ját'),
    expect.stringContaining('Boss átírta Steve e-mail címét: old2@example.com → new2@example.com'),
  ])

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

  expect((await screen.findByRole('alert')).textContent).toBe(GENERIC_ERROR)
  expect(screen.queryByRole('heading', { name: 'Fiók' })).toBeNull()
  cleanup()

  // An answer the page cannot read is no ApiError: the page's own line.
  renderPage(STEVE, { 'GET /management/players/Steve': () => ({ status: 200, data: {} }) })
  expect((await screen.findByRole('alert')).textContent).toBe('A játékost most nem sikerült betölteni.')
})

it('the runes show the dash when RunePoints gave nothing', async () => {
  renderPage({ ...STEVE, runes: null, unavailable: ['runes'] })

  await loaded()
  expect(row('Rang és rúna', 'Rúna')).toContain('—')
  expect(row('Rang és rúna', 'Rúna')).toContain('(most nem érhető el)')
})

it('an unreadable rank shows the dash, not Nincs aktív', async () => {
  renderPage({ ...STEVE, rank: null, shop_rank: null, unavailable: ['rank'] })

  await loaded()
  expect(row('Rang és rúna', 'Vásárolt rang')).toContain('—')
  expect(row('Rang és rúna', 'Vásárolt rang')).not.toContain('Nincs aktív')
  expect(header().textContent).toContain('—')
  expect(header().textContent).toContain('(most nem érhető el)')
})
