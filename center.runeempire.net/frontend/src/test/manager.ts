import type { Account } from '@/features/auth/api'

import type { Reply } from './fakeBackend'

/** A player who may open Management. */
export const MANAGER: Account = {
  uuid: 'u-1',
  username: 'boss',
  display_name: 'Boss',
  email: 'boss@example.com',
  two_factor_enabled: false,
  can_manage: true,
  registered_at: '2026-01-01T00:00:00Z',
}

/** GET /management/me with a grant that runs out in `minutes`. */
export const grantFor = (minutes: number): Reply => ({
  status: 200,
  data: { data: { signed_in: true, email: 'boss@example.com', expires_at: new Date(Date.now() + minutes * 60_000).toISOString() } },
})

/** The 30-minute grant just given (or slid). */
export const signedIn = () => grantFor(30)

/** GET /management/me without a grant. */
export const SIGNED_OUT: Reply = { status: 200, data: { data: { signed_in: false } } }
