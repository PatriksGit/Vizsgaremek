/**
 * Regression test. The bug it guards against:
 * "Management kilépés" answered after the player moved on pulls them home from the page they went to.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { useLocation } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { MANAGER, signedIn } from '@/test/manager'
import { settle } from '@/test/settle'

import { renderWebsite } from './signInPages'

beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, replace: vi.fn(), assign: vi.fn() })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function Where() {
  return <output aria-label="cím">{useLocation().pathname}</output>
}
const where = () => screen.getByLabelText('cím').textContent

function renderAt(path: string) {
  const server = {
    account: MANAGER,
    me: signedIn as () => Reply | Promise<Reply>,
    logout: (() => ({ status: 204 })) as () => Reply | Promise<Reply>,
  }
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: server.account } }),
    'GET /management/me': () => server.me(),
    'GET /management/me?peek=1': signedIn,
    'POST /management/logout': () => server.logout(),
  })
  renderWebsite(path, { beside: <Where /> })
  return { server, calls }
}

async function chooseInMenu(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))
  fireEvent.click(await screen.findByRole('menuitem', { name }))
}

async function slowLogout(moveOn: boolean) {
  const { server, calls } = renderAt('/rangok')
  let answer = () => {}
  server.logout = () => new Promise<Reply>((resolve) => (answer = () => resolve({ status: 204 })))
  await chooseInMenu('Management kilépés')
  await waitFor(() => expect(calls).toContain('POST /management/logout'))
  if (moveOn) {
    fireEvent.click(screen.getAllByRole('link', { name: 'Játékosok', hidden: true })[0])
    expect(where()).toBe('/jatekosok')
  }
  await act(async () => answer())
  await settle(50)
}

it('a late Management logout leaves the player on the page they went to', async () => {
  await slowLogout(true)
  expect(where()).toBe('/jatekosok')
})

it('without moving on the logout goes home', async () => {
  await slowLogout(false)
  expect(where()).toBe('/')
})
