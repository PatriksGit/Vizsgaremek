import type { AxiosRequestConfig } from 'axios'

import { http, type Envelope } from '@/lib/api'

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
