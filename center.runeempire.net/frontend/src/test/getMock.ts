import { vi } from 'vitest'

import { http } from '@/lib/api'

/**
 * Takes the place of http.get, so the test itself says what each address answers. Importing it is enough; everything else
 * of lib/api stays real. A test that resets the modules (vi.resetModules) gets a new http without it.
 */
export const getMock = vi.fn()
http.get = getMock as typeof http.get
