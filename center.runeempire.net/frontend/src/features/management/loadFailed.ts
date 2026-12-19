/**
 * Whether a filtered list's own load failed (useManagementPlayers, useManagementActions). Asked again, TanStack shows the
 * previous filter's answer meanwhile (keepPreviousData): still failed, so the message and the pressed button stay until
 * the answer.
 */
export function loadFailed(list: { isFetched: boolean; data: unknown; isPlaceholderData: boolean }) {
  return list.isFetched && (list.data === undefined || list.isPlaceholderData)
}
