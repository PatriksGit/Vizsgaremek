import { faHatWizard, faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link } from 'react-router'

import { EmptyState } from '@/components/app/EmptyState'
import { MANAGEMENT_PAGES } from '@/config/nav'
import { Card, CardFooter, LoadError } from '@/features/management/shared/cards'
import { goldButtonClass } from '@/features/management/shared/look'
import { PageHeader } from '@/features/management/shared/PageHeader'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import { RankList } from './RankList'
import { useManagementRanks } from './ranksApi'

const FAILED = 'Nem sikerült betölteni a rangokat.'

/**
 * /management/gazdasag (artboards Rangok, RangokSzezon, MobilRangok): the shop's ranks in the API's order (= the shop's
 * order, RankList); a rank's pencil opens its own page, "Új rang" the create page.
 */
export function ManagementRanksPage() {
  const ranks = useManagementRanks()
  const data = ranks.data?.ranks

  return (
    <>
      <PageHeader title="Gazdaság" />
      <div className="flex flex-col gap-4 md:gap-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="text-[15px] font-bold text-foreground">Rangok</h2>
          <Link
            to={MANAGEMENT_PAGES.newRank}
            onClick={blurAfterPointerClick}
            className={cn(goldButtonClass, 'max-md:w-full')}
          >
            <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
            Új rang
          </Link>
        </div>

        {!data && ranks.isFetched ? (
          <Card>
            <LoadError message={FAILED} query={ranks} />
          </Card>
        ) : data?.length === 0 ? (
          <Card>
            <EmptyState icon={faHatWizard} title="Még nincs rang" text="Az „Új rang” gombbal adhatod hozzá az elsőt." />
          </Card>
        ) : (
          <Card aria-busy={!data}>
            {!data && <p className="sr-only">Betöltés…</p>}
            {/* The moment is read only with the list (skeletons before it). */}
            <RankList ranks={data} now={new Date(ranks.data?.answeredAt ?? 0)} />
            {data && (
              <CardFooter>
                {/* Too long for one line on a phone, the note wraps under the count instead of squeezing it. */}
                <div className="flex w-full flex-wrap items-baseline gap-x-4 gap-y-1 py-0.5">
                  <span>{data.length} rang a boltban</span>
                  <span className="ml-auto text-right max-lg:ml-0 max-lg:text-left">
                    Súly: a LuckPerms-csoport súlya. A játék a nagyobb súlyú rangot mutatja.
                  </span>
                </div>
              </CardFooter>
            )}
          </Card>
        )}
      </div>
    </>
  )
}
