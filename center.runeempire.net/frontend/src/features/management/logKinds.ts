import { countFormat } from '@/lib/budapest'

import type { TagTone } from './look'
import type { ManagementAction } from './playersApi'

/** A staff-log kind: its action, its label and the Tag tone it is drawn in. */
export type LogKind = { action: string; label: string; tone: TagTone }

/**
 * The Napló's action kinds in the backend's ACTIONS order: the filter's options and each row's tag (the 2026-12-03
 * canvas: the e-mail change gold, a deleted rank red, every other kind neutral; the later rune change gold, the
 * runes' own colour).
 */
export const LOG_KINDS: (LogKind & { action: ManagementAction['action'] })[] = [
  { action: 'email_changed', label: 'E-mail csere', tone: 'gold' },
  { action: 'two_factor_disabled', label: '2FA kikapcsolás', tone: 'neutral' },
  { action: 'rank_created', label: 'Rang létrehozva', tone: 'neutral' },
  { action: 'rank_updated', label: 'Rang módosítva', tone: 'neutral' },
  { action: 'rank_gif_changed', label: 'Rang GIF', tone: 'neutral' },
  { action: 'rank_prefix_changed', label: 'Rang prefix', tone: 'neutral' },
  { action: 'rank_deleted', label: 'Rang törölve', tone: 'danger' },
  { action: 'runes_changed', label: 'Rúna', tone: 'gold' },
]

/** The entry of an action; one this list does not know yet (a newer backend) is neutral, labelled with its own name. */
export function kindOf(action: string): LogKind {
  return LOG_KINDS.find((kind) => kind.action === action) ?? { action, label: action, tone: 'neutral' }
}

/** The new value as shown. A rune change is stored as "-12000 · <reason>": its amount is grouped, with a true minus. */
export function newValueText({ action, new_value }: ManagementAction) {
  if (action !== 'runes_changed' || !new_value) return new_value
  return new_value.replace(/^([+-])(\d+)/, (_, sign: string, amount: string) => `${sign === '-' ? '−' : '+'}${countFormat.format(Number(amount))}`)
}
