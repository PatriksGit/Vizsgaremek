/**
 * The punishment card's details (Kapta / Kiosztotta / Indok). Review 2026-11-17, UI-N1: Base UI's
 * preview card opens only on a mouse hover or a keyboard focus, so on a phone a tap never opened
 * it and a muted or banned player could not read why. A tap now toggles it, a mouse click keeps
 * the card its hover opened, and Enter opens it. The hover itself is checked in a real browser.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type Punishment, PunishmentCard } from '@/features/home/PunishmentCard'
import { OWN_WORDING } from '@/features/home/wording'
import { stubBrowserApis } from '@/test/fakeBackend'

const mute = {
  kind: 'mute' as const,
  until: '2026-11-22T10:00:00Z',
  issued_at: '2026-11-15T10:00:00Z',
  issued_by: 'ModeratorX',
  reason: 'Spam a chaten',
}

function renderCard(punishment: Punishment = mute, name = /Némítva eddig/) {
  render(
    <ul>
      <PunishmentCard label={OWN_WORDING.punishment} punishment={punishment} />
    </ul>,
  )
  return screen.getByRole('button', { name })
}

/**
 * A press as the browser sends it: pointerdown with its pointer type, then the click. jsdom has no
 * PointerEvent, so the pointer type is set on a plain event (React reads it from there).
 */
function press(button: HTMLElement, pointerType: 'touch' | 'mouse') {
  fireEvent(button, Object.assign(new Event('pointerdown', { bubbles: true }), { pointerType }))
  fireEvent.click(button)
}

const reasonShown = () => screen.queryByText('Spam a chaten') !== null

beforeEach(stubBrowserApis)
afterEach(cleanup)

it('says in words what the coloured date is, once to a screen reader', () => {
  const button = renderCard()
  const pill = screen.getByText('Némítás vége')
  expect(pill.getAttribute('aria-hidden')).toBe('true')
  expect(button.contains(pill)).toBe(false)
})

describe('the punishment details', () => {
  it('a tap opens them, and a second tap closes them', async () => {
    const button = renderCard()

    press(button, 'touch')
    expect(await screen.findByText('Spam a chaten')).toBeTruthy()

    press(button, 'touch')
    await expect.poll(reasonShown).toBe(false)
  })

  it('a mouse click keeps them open', async () => {
    const button = renderCard()

    press(button, 'mouse')
    expect(await screen.findByText('Spam a chaten')).toBeTruthy()

    press(button, 'mouse')
    expect(reasonShown()).toBe(true)
  })

  it('Enter (a click without a pointer) opens them and keeps them open', async () => {
    const button = renderCard()

    fireEvent.click(button)
    expect(await screen.findByText('Spam a chaten')).toBeTruthy()

    fireEvent.click(button)
    expect(reasonShown()).toBe(true)
  })
})

describe('a locked account', () => {
  const lock: Punishment = { kind: 'lock', until: null, issued_at: '2026-11-15T10:00:00Z', issued_by: 'Boss', reason: 'Gyanús belépés' }

  it('says "Zárolva", and its details say when, by whom and why, like a ban', async () => {
    const button = renderCard(lock, /^Zárolva/)

    press(button, 'touch')
    expect(await screen.findByText('Gyanús belépés')).toBeTruthy()
    expect(screen.getByText('Zárolás')).toBeTruthy()
    expect(screen.getByText('Boss')).toBeTruthy()
    expect(screen.getByText('2026. nov. 15. 11:00')).toBeTruthy()
  })

  it('a lock given without a reason shows a dash, not an empty line', async () => {
    press(renderCard({ ...lock, reason: '' }, /^Zárolva/), 'touch')

    expect((await screen.findByText('Indok')).nextElementSibling?.textContent).toBe('—')
  })
})
