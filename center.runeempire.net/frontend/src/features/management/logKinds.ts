import type { ManagementAction } from './playersApi'

type Kind = { action: ManagementAction['action']; label: string; tone: string }

/** The Napló's action kinds in the backend's ACTIONS order: the filter's options and each row's label, in the site's tokens. */
export const LOG_KINDS: Kind[] = [
  { action: 'email_changed', label: 'E-mail csere', tone: 'bg-primary/10 text-primary' },
  { action: 'two_factor_disabled', label: '2FA kikapcsolás', tone: 'bg-raised text-discord-soft' },
  { action: 'rank_created', label: 'Rang létrehozva', tone: 'bg-raised text-soft' },
  { action: 'rank_updated', label: 'Rang módosítva', tone: 'bg-raised text-soft' },
  { action: 'rank_gif_changed', label: 'Rang GIF', tone: 'bg-raised text-soft' },
  { action: 'rank_prefix_changed', label: 'Rang prefix', tone: 'bg-raised text-soft' },
  { action: 'rank_deleted', label: 'Rang törölve', tone: 'bg-danger/10 text-danger' },
]

/** The entry of an action (every action has one). */
export function kindOf(action: ManagementAction['action']): Kind {
  return LOG_KINDS.find((kind) => kind.action === action) ?? LOG_KINDS[0]
}
