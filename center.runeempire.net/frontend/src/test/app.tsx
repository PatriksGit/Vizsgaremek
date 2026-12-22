import { render } from '@testing-library/react'
import { vi } from 'vitest'

import type { Handler } from './fakeBackend'

/**
 * The whole app at `path`, on a fake backend with these answers; returns the calls it gets. App keeps the router, the
 * query client and the axios client as module singletons, so each call opens a fresh copy of them.
 */
export async function openApp(routes: Record<string, Handler>, path = '/') {
  vi.resetModules()
  const { installFakeBackend } = await import('./fakeBackend')
  const calls = installFakeBackend(routes)
  window.history.pushState({}, '', path)
  const { default: App } = await import('@/App')
  render(<App />)
  return calls
}
