import { track, reportFailure, apiOperation } from '../monitoring/metrics'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: unknown

  constructor(status: number, code: string, message: string, fields?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

export type Page<T> = { items: T[]; nextCursor: string | null }
export type Pagination = { limit?: number; cursor?: string }
type Options = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  query?: Record<string, string | number | undefined>
  body?: unknown
  key?: string
  version?: number
  anonymous?: boolean
}

export function createClient(baseUrl: string, token?: () => string | undefined, timeoutMs = 15000) {
  const root = baseUrl.replace(/\/+$/, '')
  return async function request<T>(path: string, options: Options = {}): Promise<T> {
    const params = Object.entries(options.query ?? {})
      .filter(([, value]) => value !== undefined)
      .map(([name, value]) => encodeURIComponent(name) + '=' + encodeURIComponent(String(value)))
    const url = root + path + (params.length ? '?' + params.join('&') : '')
    const headers: Record<string, string> = { Accept: 'application/json' }
    const access = !options.anonymous && token?.()
    if (access) headers.Authorization = 'Bearer ' + access
    if (options.body !== undefined) headers['Content-Type'] = 'application/json'
    if (options.key) headers['Idempotency-Key'] = options.key
    if (options.version !== undefined) headers['If-Match'] = '"' + options.version + '"'
    const started = Date.now()
    let status = 0
    let success = false
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(url, {
        method: options.method ?? 'GET', headers, signal: controller.signal,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      })
      status = response.status
      if (status >= 500) reportFailure('API_SERVER_ERROR')
      success = response.ok
      if (response.status === 204) return undefined as T
      const text = await response.text()
      let data
      try {
        data = JSON.parse(text)
      } catch {
        if ([502, 503, 504].includes(status)) {
          throw new ApiError(status, 'SERVICE_UNAVAILABLE', 'Máy chủ tạm thời chưa phản hồi. Vui lòng thử lại sau ít phút.')
        }
        throw new ApiError(response.status, 'INVALID_RESPONSE', 'Phản hồi máy chủ không hợp lệ.')
      }
      if (!response.ok) {
        const error = data?.error
        throw new ApiError(response.status, error?.code ?? 'HTTP_ERROR',
          error?.message ?? 'Lỗi máy chủ HTTP ' + response.status, error?.fields)
      }
      return data as T
    } catch (error) {
      success = false
      if (controller.signal.aborted) throw new ApiError(0, 'TIMEOUT', 'Máy chủ phản hồi quá chậm.')
      if (error instanceof ApiError) throw error
      throw new ApiError(0, 'NETWORK_ERROR', 'Không thể kết nối máy chủ. Hãy kiểm tra mạng.')
    } finally {
      clearTimeout(timer)
      track('api_request_completed', { operation: apiOperation(path), method: options.method ?? 'GET',
        status, success: success ? 1 : 0, duration_ms: Date.now() - started })
    }
  }
}

export type Client = ReturnType<typeof createClient>
export function tripPath(id: string) {
  return '/trips/' + encodeURIComponent(id)
}
