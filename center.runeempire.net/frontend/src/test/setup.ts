import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

import { stubBrowserApis } from './browserApis'

/*
 * findBy* and waitFor give up after 1 s by default. A whole-app render takes a few hundred milliseconds alone and more
 * than 1 s under the full parallel run on a busy machine (the account menu's Management kilépés: 340-530 ms alone,
 * failed at 1 s), so they wait up to 3 s: still under the 5 s test timeout, so a
 * miss fails with the page printed, not as a bare time-out.
 */
configure({ asyncUtilTimeout: 3000 })

stubBrowserApis()

/*
 * After every test the page is unmounted and the mocks forget their calls. A file's own afterEach runs before this one:
 * a test that must unmount first (before the real timers or an empty query client come back) calls cleanup() itself.
 */
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
