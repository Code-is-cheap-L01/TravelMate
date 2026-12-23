import { createClient, type Client } from './client.ts'
import { authApi } from './auth.ts'
import { tripsApi } from './trips.ts'
import { expensesApi } from './expenses.ts'
import { syncApi } from './sync.ts'

export function createApi(baseUrl: string, getAccessToken: () => string | undefined) {
  return apiFromClient(createClient(baseUrl, getAccessToken))
}

export function apiFromClient(request: Client) {
  return {
    auth: authApi(request),
    trips: tripsApi(request),
    expenses: expensesApi(request),
    sync: syncApi(request),
  }
}
