/*
 * What Dialog and AlertDialog look like: one backdrop, one centred box and one title for every popup of the site.
 * They stay two components: an AlertDialog does not close on a click outside and is announced as an alert.
 */

export const dialogBackdropLook =
  "fixed inset-0 isolate z-50 bg-black/60 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"

export const dialogBoxLook =
  "fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100svh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-[16px] border border-line bg-card p-4 text-popover-foreground duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none"

export const dialogTitleLook = "font-heading text-xl leading-tight font-bold"
