import { useNavigate } from 'react-router'

import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { useHere } from '@/hooks/useHere'
import { ApiError } from '@/lib/api'
import { toastError } from '@/lib/toastError'

/**
 * Another manager deleted the rank while its page was open: any write (Mentés, an upload, the delete) answers
 * ranks.not_found. Then the toast says so and the page returns to the list, unless the manager has already left it
 * (review A2-1: a late answer must not pull them back). True when it was that answer.
 */
export function useLeaveWhenGone() {
  const navigate = useNavigate()
  const here = useHere()
  return (failure: unknown) => {
    if (!(failure instanceof ApiError && failure.code === 'ranks.not_found')) return false
    toastError(failure)
    if (here.current !== null) navigate(MANAGEMENT_PAGES.economy, { replace: true })
    return true
  }
}
