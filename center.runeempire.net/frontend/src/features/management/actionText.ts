import type { ManagementAction } from './playersApi'

/** One staff log entry as a sentence, for the player's dialog and the Napló. */
export function actionText(action: ManagementAction): string {
  const manager = action.manager.name
  const target = action.target.name
  switch (action.action) {
    case 'email_changed':
      return `${manager} átírta ${target} e-mail címét: ${action.old_value ?? 'nincs'} → ${action.new_value ?? 'nincs'}`
    case 'two_factor_disabled':
      return `${manager} kikapcsolta ${target} 2FA-ját`
    case 'rank_created':
      return `${manager} létrehozta a(z) ${action.new_value} rangot (${target})`
    case 'rank_updated':
      return `${manager} módosította a(z) ${target} rangot: ${action.old_value} → ${action.new_value}`
    case 'rank_gif_changed':
      return `${manager} lecserélte a(z) ${target} rang GIF-jét`
    case 'rank_prefix_changed':
      return `${manager} módosította a(z) ${target} rang prefix képét`
    case 'rank_deleted':
      return `${manager} törölte a(z) ${action.old_value} rangot (${target})`
  }
}
