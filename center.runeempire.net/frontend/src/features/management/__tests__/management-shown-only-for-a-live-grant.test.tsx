/**
 * The Management frame shows only while the grant is sure: not from an earlier visit's answer while the new check is on
 * its way, and not after "Management kilépés", wherever in Management the manager is when the logout ends.
 */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { leaveManagement, openManagerMenu } from '@/test/managementMenu'
import { MANAGER, signedIn } from '@/test/manager'

import { HomeWithBack } from './HomeWithBack'
import { frame, frameShown, renderWebsite } from './signInPages'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const never = () => new Promise<never>(() => {})

it("a return to Management waits for the new check, without the last visit's answer", async () => {
  let me: () => Reply | Promise<Reply> = signedIn
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': () => me(),
    'GET /management/me?peek=1': never,
  })
  renderWebsite('/management', { home: <HomeWithBack /> })
  await frameShown()
  fireEvent.click(within(await openManagerMenu()).getByRole('menuitem', { name: 'Vissza a Centerbe' }))
  await screen.findByRole('heading', { name: 'Főoldal' })
  // Past the answer's five fresh seconds; the next check is slow.
  await act(() => vi.advanceTimersByTimeAsync(6_000))
  me = never

  fireEvent.click(screen.getByRole('button', { name: 'Vissza (böngésző)' }))

  await waitFor(() => expect(calls.filter((call) => call === 'GET /management/me')).toHaveLength(2))
  expect(frame()).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('Betöltés…')
})

it('a slow logout leaves Management also from the page opened meanwhile', async () => {
  let answer = () => {}
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: MANAGER } }),
    'GET /management/me': signedIn,
    'GET /management/me?peek=1': never,
    'POST /management/logout': () => new Promise<Reply>((resolve) => (answer = () => resolve({ status: 204 }))),
  })
  renderWebsite('/management')
  await frameShown()

  await leaveManagement()
  fireEvent.click(within(frame()!).getByRole('link', { name: 'Játékosok', hidden: true }))
  await screen.findByText('Játékosok oldal')
  await act(async () => answer())

  expect(await screen.findByRole('heading', { name: 'Főoldal' })).toBeTruthy()
  expect(frame()).toBeNull()
})
