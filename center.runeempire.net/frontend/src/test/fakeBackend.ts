import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'

import { http } from '@/lib/api'

/**
 * Test-only fake of the Laravel API, plugged in as the axios adapter of the
 * real client, so the interceptors and toApiError still run. Non-2xx answers
 * are rejected the way axios's own settle() does it.
 */
export type Reply = { status: number; data?: unknown; headers?: Record<string, string> }
export type Handler = (config: InternalAxiosRequestConfig) => Reply | Promise<Reply>

export function answer(config: InternalAxiosRequestConfig, { status, data, headers = {} }: Reply): Promise<AxiosResponse> {
  const response: AxiosResponse = { data, status, statusText: String(status), headers, config, request: {} }
  if (status >= 200 && status < 300) return Promise.resolve(response)
  return Promise.reject(
    new AxiosError(
      `Request failed with status code ${status}`,
      status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
      config,
      {},
      response,
    ),
  )
}

export function installFakeBackend(routes: Record<string, Handler>) {
  const calls: string[] = []
  http.defaults.adapter = async (config) => {
    const key = `${config.method?.toUpperCase()} ${config.url}`
    calls.push(key)
    if (key === 'GET /sanctum/csrf-cookie') return answer(config, { status: 204 })
    const handler = routes[key]
    if (!handler) return answer(config, { status: 404, data: { message: `no fake for ${key}` } })
    return answer(config, await handler(config))
  }
  return calls
}
