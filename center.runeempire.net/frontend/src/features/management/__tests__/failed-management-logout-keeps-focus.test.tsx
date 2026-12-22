/**
 * Regression test. The bug it guards against: the phone menu's "Management kilépés" switched off while the logout was on
 * its way. When it failed, the page and the menu stayed but the keyboard focus was gone (on <body>).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { ManagementFrame } from '@/features/management/ManagementFrame'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { toastMock } from '@/test/toastMock'

it('a failed logout leaves the focus on its button, and a second press meanwhile sends nothing', async () => {
  let answer: ((reply: Reply) => void) | undefined
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: null } }),
    'POST /management/logout': () => new Promise<Reply>((resolve) => (answer = resolve)),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management']}>
        <ManagementFrame email="boss@example.com">
          <p>Áttekintés oldal</p>
        </ManagementFrame>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Menü' }))
  const button = screen.getByRole('button', { name: 'Management kilépés' })
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(answer).toBeDefined())
  await waitFor(() => expect(button.matches(':disabled, [aria-disabled=true]')).toBe(true))
  // A browser takes the focus off a disabled button; jsdom leaves it there, so the attribute itself is checked.
  expect(button.hasAttribute('disabled')).toBe(false)
  fireEvent.click(button)

  answer!({ status: 503, data: { message: 'Most nem megy.', code: 'service_unavailable' } })
  await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('Most nem megy.', expect.anything()))
  expect(calls.filter((call) => call === 'POST /management/logout')).toHaveLength(1)
  await waitFor(() => expect(button.getAttribute('aria-disabled')).not.toBe('true'))
  expect(document.activeElement).toBe(button)
})
