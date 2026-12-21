import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { MANAGEMENT_PAGES } from '@/config/nav'
import { ConfirmDialog } from '@/features/management/shared/dialogs'
import { useHere } from '@/hooks/useHere'
import { countFormat } from '@/lib/budapest'
import { toastError } from '@/lib/toastError'

import { useDeleteRank, type ManagementRank } from './ranksApi'
import { useLeaveWhenGone } from './useLeaveWhenGone'

/**
 * "Biztosan?" before the rank goes; on success back to the list. The page holds `open` and draws it once -- why: its
 * button stands in two places (the bar, or a phone's own block), and a phone turned on its side swaps them.
 */
export function DeleteRankDialog({ rank, open, onClose }: { rank: ManagementRank; open: boolean; onClose: () => void }) {
  const remove = useDeleteRank(rank.group)
  const navigate = useNavigate()
  const here = useHere()
  const leaveWhenGone = useLeaveWhenGone()

  // Awaited, not mutate()'s callbacks: those never run once the manager has gone Back, and a failure would stay unsaid.
  async function confirm() {
    try {
      await remove.mutateAsync()
      toast.success('Rang törölve.')
      if (here.current !== null) navigate(MANAGEMENT_PAGES.economy, { replace: true })
    } catch (failure) {
      onClose()
      if (!leaveWhenGone(failure)) toastError(failure)
    }
  }

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`Rang törlése: ${rank.name}`}
      description={`${goneSentence(rank)} ${holdersSentence(rank)} Ez nem vonható vissza.`}
      action="Törlés"
      danger
      pending={remove.isPending}
      onConfirm={confirm}
    />
  )
}

/** The first line of the delete confirm: only the images the rank really has are named as going. */
function goneSentence({ gifUrl, prefixUrl }: ManagementRank) {
  if (gifUrl && prefixUrl) return 'A rang lekerül a boltból, a GIF-je és a prefix képe is törlődik.'
  if (gifUrl) return 'A rang lekerül a boltból, a GIF-je is törlődik.'
  if (prefixUrl) return 'A rang lekerül a boltból, a prefix képe is törlődik.'
  return 'A rang lekerül a boltból.'
}

/** What a delete means for the players who hold the rank: only the shop listing goes, they keep the group in game. */
function holdersSentence({ holders, prices }: ManagementRank) {
  // A rank sold for good has the one price without days.
  const until = prices.some((price) => price.days === null) ? '' : ', amíg le nem jár'

  if (holders === null) return 'Most nem látszik, hány játékosnak van meg.'
  if (holders === 0) return 'Most egyik játékosnak sincs meg.'
  if (holders === 1) return `1 játékosnak most megvan: a játékban megtartja${until}.`
  return `${countFormat.format(holders)} játékosnak most megvan: a játékban megtartják${until}.`
}
