import type { MyStats } from '@/features/home/api'

/** The signed-in player of the shop's and the runes' tests. */
export const account = {
  uuid: '00000000-0000-0000-0000-000000000009',
  username: 'shopper',
  display_name: 'Shopper',
  registered_at: '2026-01-01T10:00:00Z',
}

/** What GET /me/stats sends for a player who has only runes. */
export const statsWith = (runes: number): MyStats => ({ runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] })
