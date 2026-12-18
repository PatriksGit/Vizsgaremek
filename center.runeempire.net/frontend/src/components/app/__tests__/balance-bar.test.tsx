/**
 * The balance bar's number: still as the page opens, counted through (and lit for a moment) when it changes, up or down;
 * at once under reduced motion.
 */
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { BalanceBar } from '@/components/app/BalanceBar'

let reduced = false

beforeEach(() => {
  reduced = false
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const number = (container: HTMLElement) => container.querySelector('.tabular-nums')!
const shown = (container: HTMLElement) => Number(number(container).textContent?.replace(/\D/g, ''))
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

it('opens at the balance, and counts only a change', async () => {
  const { container, rerender } = render(<BalanceBar balance={5000} />)
  expect(shown(container)).toBe(5000)
  expect(number(container).classList).not.toContain('balance-changed')
  await advance(1000)
  expect(shown(container)).toBe(5000)

  rerender(<BalanceBar balance={3000} />)
  expect(number(container).classList).toContain('balance-changed')
  await advance(200)
  expect(shown(container)).toBeLessThan(5000)
  expect(shown(container)).toBeGreaterThan(3000)
  await advance(1000)
  expect(shown(container)).toBe(3000)

  // Back to the number the page opened with: a change like any other.
  rerender(<BalanceBar balance={5000} />)
  expect(number(container).classList).toContain('balance-changed')
  await advance(1000)
  expect(shown(container)).toBe(5000)
})

it('shows the new balance at once under reduced motion', () => {
  reduced = true
  const { container, rerender } = render(<BalanceBar balance={5000} />)
  rerender(<BalanceBar balance={3000} />)
  expect(shown(container)).toBe(3000)
})
