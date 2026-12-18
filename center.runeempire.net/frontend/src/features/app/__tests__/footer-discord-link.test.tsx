/** Both footers' Discord link leads to the server's invite, in a new tab and saying so; a page that does not exist yet stays '#'. */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import { SiteFooter } from '@/components/SiteFooter'
import { site } from '@/config/site'
import { AppFooter } from '@/features/app/AppFooter'

afterEach(cleanup)

it.each([
  ['the logged-in pages', AppFooter],
  ['the guest pages', SiteFooter],
])('%s: Discord opens the invite in a new tab', (_, Footer) => {
  render(<Footer />, { wrapper: MemoryRouter })
  const link = screen.getByRole('link', { name: 'Discord (új lapon nyílik)' })
  expect(link.getAttribute('href')).toBe(site.discordInviteUrl)
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  expect(screen.getByRole('link', { name: 'YouTube' }).getAttribute('target')).toBeNull()
})
