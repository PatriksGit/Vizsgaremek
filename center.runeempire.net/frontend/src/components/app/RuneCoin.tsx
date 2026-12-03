import { cn } from '@/lib/utils'

/**
 * The RuneEmpire rune coin (owner, 2026-12-03): the server's own coin next to a rune price, in place of Font
 * Awesome's generic coins. public/rune-coin.png is the owner's 512 px coin scaled to 96 px (sharp up to 32 px on a
 * 3x screen, 14 KB). Decorative: the price beside it already says "rúna".
 */
export function RuneCoin({ className }: { className?: string }) {
  return (
    <img
      src="/rune-coin.png"
      alt=""
      aria-hidden="true"
      width={96}
      height={96}
      draggable={false}
      className={cn('size-5 shrink-0 select-none', className)}
    />
  )
}
