import { NativeSelect } from '@/components/ui/native-select'
import { SearchBox } from '@/features/management/shared/controls'
import { PageHeader } from '@/features/management/shared/PageHeader'
import { useListAddress } from '@/features/management/shared/useListAddress'

import type { ActionsFilters } from './logApi'
import { LOG_KINDS } from './logKinds'
import { ManagementLog } from './ManagementLog'

/** The longest text the backend accepts (q is max:64); the box stops there. */
const MAX_SEARCH = 64

/** The address's parameters: the text and the action kind. */
const ADDRESS_KEYS = ['q', 'muvelet'] as const

/**
 * /management/naplo (artboard Log): a search box (player, staff or value) and an action filter, both held in the address
 * (?q=&muvelet=), then (ManagementLog) every staff action in one card, grouped by Budapest day, newest first, 25 at a time.
 */
export function ManagementLogPage() {
  const { params, q, text, setText, change, clear } = useListAddress(ADDRESS_KEYS)
  const muvelet = params.get('muvelet')
  const kind = LOG_KINDS.find((entry) => entry.action === muvelet)?.action ?? ''
  const filters: ActionsFilters = { q, kind }

  return (
    <>
      <PageHeader title="Napló" />
      <div className="flex flex-col gap-4 md:gap-5">
        <section aria-label="Keresés és szűrő" className="flex flex-col gap-3 md:flex-row md:flex-wrap">
          <div className="flex min-w-0 flex-col md:flex-[1_1_17.5rem]">
            <SearchBox label="Keresés a naplóban" placeholder="Játékos, staff vagy érték" value={text} onChange={setText} maxLength={MAX_SEARCH} />
          </div>
          <NativeSelect
            aria-label="Művelet"
            value={kind}
            onChange={(event) => change('muvelet', event.target.value)}
            className="min-w-0 md:min-w-37.5 md:flex-[0_1_11.875rem]"
          >
            <option value="">Művelet: mind</option>
            {LOG_KINDS.map((entry) => (
              <option key={entry.action} value={entry.action}>
                {entry.label}
              </option>
            ))}
          </NativeSelect>
        </section>

        <ManagementLog filters={filters} onClear={clear} />
      </div>
    </>
  )
}
