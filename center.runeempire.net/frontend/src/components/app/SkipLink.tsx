/**
 * The first Tab stop of a frame (AppLayout, ManagementFrame): past the menu straight to the page's
 * `<main id="tartalom" tabIndex={-1}>`. It moves the focus itself: following the #tartalom fragment would add a
 * history entry without the page's router state (a profile's back link).
 */
export function SkipLink() {
  return (
    <a
      href="#tartalom"
      onClick={(event) => {
        event.preventDefault()
        document.getElementById('tartalom')?.focus()
      }}
      className="sr-only z-50 rounded-lg bg-primary font-semibold text-primary-foreground focus:not-sr-only focus:px-4 focus:py-2 focus:fixed focus:top-3 focus:left-3"
    >
      Ugrás a tartalomra
    </a>
  )
}
