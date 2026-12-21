import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { rankColor } from '@/components/app/rankColor'
import { countFormat } from '@/lib/budapest'

import type { MyRank } from './api'
import { BuyBox } from './BuyBox'
import { Markdown } from '@/components/app/Markdown'
import { ownershipOf } from './ownership'
import { RankBanner, RankStatus } from './RankParts'
import { accentVars } from './shop'
import type { RankDialog } from './useRankDialog'

type RankDetailsDialogProps = {
  dialog: RankDialog
  /** The player's ranks; undefined when they are not read. */
  mine: MyRank[] | undefined
  /** The player's runes: undefined while loading, null when they cannot be read. */
  balance: number | null | undefined
  now: Date
  /** Opens the purchase on this many days (null: for good). */
  onBuy: (days: number | null) => void
}

/**
 * "Tudj meg többet a rangról": the banner and the name on top, the rank's Markdown text as one scrolling document, and
 * the BuyBox always in view at the bottom. There is no product page behind it, so it repeats what the card says (the
 * rank colour, the season, until when it is the player's) and shows the balance above the BuyBox.
 */
export function RankDetailsDialog({ dialog, mine, balance, now, onBuy }: RankDetailsDialogProps) {
  const { rank } = dialog
  const ownership = rank && ownershipOf(rank, mine, now)

  return (
    <Dialog
      open={dialog.open && dialog.onSale}
      onOpenChange={(next) => !next && dialog.close()}
      onOpenChangeComplete={(next) => !next && dialog.closed()}
    >
      <DialogContent
        style={accentVars(rank?.color ?? null)}
        // Not too low from sm for a short text. The corner X lies on the banner, so it gets a dark ground of its own.
        className="flex flex-col gap-0 overflow-hidden p-0 sm:min-h-[min(36rem,calc(100svh-2rem))] sm:max-w-160 *:data-[slot=dialog-close]:bg-background/80"
      >
        {rank && ownership && (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {/* Lower in a low window (a small laptop), or nothing of the text would show under it. */}
              <RankBanner
                rank={rank}
                // On a phone the corner X would lie on the last letter of a wide GIF.
                className="w-full border-b border-border bg-background p-2 max-sm:px-15 [@media(max-height:50rem)]:max-h-36"
              />
              <div className="flex flex-col gap-4 p-6">
                <div className="flex flex-col items-center gap-2 text-center">
                  <DialogTitle
                    className="px-8 font-heading text-[28px] leading-tight font-bold"
                    style={rankColor(rank.color)}
                  >
                    {rank.name}
                  </DialogTitle>
                  <RankStatus rank={rank} ownership={ownership} now={now} />
                </div>
                <Markdown>{rank.details}</Markdown>
              </div>
            </div>
            <div className="flex flex-col gap-2.5 border-t border-border p-4 sm:px-6">
              {typeof balance === 'number' && (
                <span className="text-center text-xs font-semibold text-muted-foreground">
                  Egyenleged: <strong className="text-foreground">{countFormat.format(balance)} rúna</strong>
                </span>
              )}
              <BuyBox key={rank.group} rank={rank} ownership={ownership} now={now} onBuy={onBuy} />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
