import { cn } from '@/lib/utils'

/**
 * The RuneEmpire rune stone (owner, 2026-12-03; the final art 2026-12-06): the server's own rune next to a rune price,
 * in place of Font Awesome's generic coins. public/rune-coin.png is the owner's 1254 px rune.png, cropped to a square
 * around the stone and scaled to 96 px (sharp up to 32 px on a 3x screen, 17 KB). Decorative: the price beside it
 * already says "rúna".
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
