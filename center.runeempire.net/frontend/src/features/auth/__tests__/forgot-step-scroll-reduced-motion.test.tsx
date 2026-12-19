/**
 * Regression test (review 2026-12-18, second round, A14-2). The bug it guards against:
 * on a phone that asks for reduced motion the forgotten password panel still scrolls its next step into view
 * with an animation; the rest of the site asks first (PlayerPunishments, useCountUp, SkinViewer3D).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/** A phone, with or without reduced motion; returns how the code step scrolled into view. */
async function scrollOfCodeStep(reducedMotion: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: query.includes('prefers-reduced-motion') ? reducedMotion : true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
  installFakeBackend({
    'POST /auth/password/forgot': () => ({
      status: 202,
      headers: { date: new Date().toUTCString() },
      data: {
        data: {
          email: 'steve@example.com',
          expires_at: new Date(Date.now() + 900_000).toISOString(),
          resend_at: new Date(Date.now() + 600_000).toISOString(),
        },
      },
    }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ForgotPasswordForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('E-mail cím'), { target: { value: 'steve@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Kód küldése' }))
  await screen.findByLabelText('Kód az e-mailből')
  return scroll.mock.calls.at(-1)?.[0]
}

it('under reduced motion the code step jumps into view', async () => {
  expect(await scrollOfCodeStep(true)).toEqual({ block: 'nearest', behavior: 'auto' })
})

it('without it the code step scrolls smoothly', async () => {
  expect(await scrollOfCodeStep(false)).toEqual({ block: 'nearest', behavior: 'smooth' })
})
