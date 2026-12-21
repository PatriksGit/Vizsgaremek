/**
 * A button's text that changes while the button works ("Mentés", "Mentés…"). Both texts keep their room (the invisible
 * pseudo-elements), so the button is always as wide as the longer one and the button beside it does not move.
 */
export function ButtonLabel({ text, busyText, busy }: { text: string; busyText: string; busy: boolean }) {
  return (
    <span
      data-text={text}
      data-busy-text={busyText}
      className="inline-grid [text-decoration:inherit] justify-items-center before:invisible before:h-0 before:content-[attr(data-text)] after:invisible after:h-0 after:content-[attr(data-busy-text)]"
    >
      {busy ? busyText : text}
    </span>
  )
}
