import type { Member, Stop, Trip } from '../models'
import { tripPath, type Client, type Page, type Pagination } from './client.ts'

export function tripsApi(request: Client) {
  return {
    list: (query?: Pagination) => request<Page<Trip>>('/trips', { query }),
    get: (id: string) => request<Trip>(tripPath(id)),
    create: (body: Pick<Trip, 'id' | 'name' | 'startDate' | 'endDate' | 'timeZone'>, key: string) =>
      request<Trip>('/trips', { method: 'POST', body, key }),
    members: (id: string) => request<Page<Member>>(tripPath(id) + '/members'),
    stops: (id: string, query?: Pagination & { day?: number }) =>
      request<Page<Stop>>(tripPath(id) + '/stops', { query }),
  }
}
