import { describe, expect, it } from 'vitest'

import { actionText } from '@/features/management/actionText'
import type { ManagementAction } from '@/features/management/playersApi'

function entry(action: ManagementAction['action'], oldValue: string | null, newValue: string | null): ManagementAction {
  return {
    id: 1,
    action,
    manager: { name: 'Patrik', email: 'p@example.com' },
    target: { name: 'vip', type: 'rank' },
    old_value: oldValue,
    new_value: newValue,
    created_at: '2026-11-30T10:00:00Z',
  }
}

describe('actionText', () => {
  it('keeps the two player sentences', () => {
    expect(actionText({ ...entry('email_changed', 'a@x.hu', 'b@x.hu'), target: { name: 'Steve', type: 'player' } })).toBe(
      'Patrik átírta Steve e-mail címét: a@x.hu → b@x.hu',
    )
    expect(actionText({ ...entry('two_factor_disabled', null, null), target: { name: 'Steve', type: 'player' } })).toBe('Patrik kikapcsolta Steve 2FA-ját')
  })

  it('says a rank was created', () => {
    expect(actionText(entry('rank_created', null, 'Vip'))).toBe('Patrik létrehozta a(z) Vip rangot (vip)')
  })

  it('says a rank was changed, old to new', () => {
    expect(actionText(entry('rank_updated', 'Név: A', 'Név: B'))).toBe('Patrik módosította a(z) vip rangot: Név: A → Név: B')
  })

  it('says the GIF was replaced', () => {
    expect(actionText(entry('rank_gif_changed', null, null))).toBe('Patrik lecserélte a(z) vip rang GIF-jét')
  })

  it('says the prefix image was changed', () => {
    expect(actionText(entry('rank_prefix_changed', null, null))).toBe('Patrik módosította a(z) vip rang prefix képét')
  })

  it('says a rank was deleted', () => {
    expect(actionText(entry('rank_deleted', 'Vip', null))).toBe('Patrik törölte a(z) Vip rangot (vip)')
  })
})
