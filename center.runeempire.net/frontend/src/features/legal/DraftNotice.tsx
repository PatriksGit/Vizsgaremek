import { Notice } from '@/components/app/Notice'

import { type LegalTextId, legalTexts } from './texts'

/** Says that a legal text is not final while anything in it is still to be filled in. */
export function DraftNotice({ id }: { id: LegalTextId }) {
  if (!legalTexts[id].text.includes('[kitöltendő')) return null
  return (
    <Notice tone="warn">
      <p>Ez még csak tervezet: a [kitöltendő] részek még hiányoznak.</p>
    </Notice>
  )
}
