import type { AxiosRequestConfig, AxiosResponse } from 'axios'

import { http, serverMoment, type Envelope } from '@/lib/api'

/*
 * Calls whose answer is only the resource: they give back the payload, so the envelope is unwrapped here, in one place
 * (a later backend may answer without it). A call that also reads the status or a header uses `http` with Envelope.
 * A module of its own, apart from lib/api.ts: the tests replace `http` there, and these must use that replacement.
 */

export const getData = async <T>(url: string, config?: AxiosRequestConfig) => (await http.get<Envelope<T>>(url, config)).data.data

export const postData = async <T>(url: string, body?: unknown, config?: AxiosRequestConfig) =>
  (await http.post<Envelope<T>>(url, body, config)).data.data

export const putData = async <T>(url: string, body?: unknown) => (await http.put<Envelope<T>>(url, body)).data.data

export const deleteData = async <T>(url: string) => (await http.delete<Envelope<T>>(url)).data.data

/** A payload with the server's moment of the answer (epoch ms, from its Date header): the pages say "Ma" on the server's day. */
export type Answered<T> = T & { answeredAt: number }

/** A response's payload with its moment. A body without the payload fails the request, never a bare `{answeredAt}`. */
export function answered<T>(response: AxiosResponse<Envelope<T>>): Answered<T> {
  const payload = response.data.data
  if (!payload) throw new Error('The answer has no data.')
  return { ...payload, answeredAt: serverMoment(response.headers?.date) }
}

/** One page of a log, newest first; `next_cursor` asks for the older ones. */
type LogPage<Row> = Answered<{ data: Row[]; meta: { next_cursor: string | null } }>

/** The useInfiniteQuery options of a log that comes page by page by cursor. */
export function logPages<Row>(url: string, filters?: Record<string, string>) {
  return {
    queryFn: async ({ pageParam }: { pageParam: string | null }): Promise<LogPage<Row>> => {
      const response = await http.get<Omit<LogPage<Row>, 'answeredAt'>>(url, { params: { ...filters, ...(pageParam && { cursor: pageParam }) } })
      // As in `answered`: the page would crash on it, where a failed load shows its sentence and "Újrapróbálás".
      if (!response.data.data || !response.data.meta) throw new Error('The answer has no data.')
      return { ...response.data, answeredAt: serverMoment(response.headers?.date) }
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last: LogPage<Row>) => last.meta.next_cursor ?? undefined,
  }
}
