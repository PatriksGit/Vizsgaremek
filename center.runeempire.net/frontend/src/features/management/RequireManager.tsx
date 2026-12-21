import type { ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router'

import { PAGES } from '@/features/app/nav'
import { useAccount } from '@/features/auth/queries'

/**
 * The management pages are for accounts with the permission; anyone else goes home. A refused sign-in (?error=) goes
 * through: ManagementPage says why and leads home, also when the permission itself is what is gone.
 */
export function RequireManager({ children }: { children: ReactNode }) {
  const account = useAccount().data
  const [params] = useSearchParams()
  return account?.can_manage || params.has('error') ? children : <Navigate to={PAGES.home} replace />
}
