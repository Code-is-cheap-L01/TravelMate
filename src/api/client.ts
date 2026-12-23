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
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(url, {
        method: options.method ?? 'GET', headers, signal: controller.signal,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      })
      if (response.status === 204) return undefined as T
      const text = await response.text()
      let data
      try {
        data = JSON.parse(text)
      } catch {
        throw new ApiError(response.status, 'INVALID_RESPONSE', 'Phản hồi máy chủ không hợp lệ.')
      }
      if (!response.ok) {
        const error = data?.error
        throw new ApiError(response.status, error?.code ?? 'HTTP_ERROR',
          error?.message ?? 'Lỗi máy chủ HTTP ' + response.status, error?.fields)
      }
      return data as T
    } catch (error) {
      if (controller.signal.aborted) throw new ApiError(0, 'TIMEOUT', 'Máy chủ phản hồi quá chậm.')
      if (error instanceof ApiError) throw error
      throw new ApiError(0, 'NETWORK_ERROR', 'Không thể kết nối máy chủ. Hãy kiểm tra mạng.')
    } finally {
      clearTimeout(timer)
    }
  }
}

export type Client = ReturnType<typeof createClient>
export function tripPath(id: string) {
  return '/trips/' + encodeURIComponent(id)
}
