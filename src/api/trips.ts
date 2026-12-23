import type { TripInvite } from '../features/trips/types'
import type { Member, Stop, Trip } from '../models'
import { tripPath, type Client, type Page, type Pagination } from './client.ts'

export function tripsApi(request: Client) {
  return {
    ticket: (key: string) => request<{ ticket: string }>('/realtime-ticket', { method: 'POST', key, body: {} }),
    invite: (id: string, key: string) => request<TripInvite>(tripPath(id) + '/invites', { method: 'POST', key, body: {} }),
    accept: (inviteCode: string, key: string) => request<Member>('/invites/accept', {
      method: 'POST', key, body: { inviteCode },
    }),
    revoke: (id: string, inviteId: string, key: string) =>
      request<void>(tripPath(id) + '/invites/' + encodeURIComponent(inviteId), { method: 'DELETE', key }),
    remove: (member: Member, key: string) =>
      request<void>(tripPath(member.tripId) + '/members/' + encodeURIComponent(member.id),
        { method: 'DELETE', key, version: member.version }),
    transfer: (trip: Trip, newOwnerMemberId: string, key: string) =>
      request<Trip>(tripPath(trip.id) + '/owner', { method: 'PATCH', key, version: trip.version, body: { newOwnerMemberId } }),
    leave: (id: string, key: string) => request<void>(tripPath(id) + '/members/me', { method: 'DELETE', key }),
    reorder: (id: string, day: number, stops: Stop[], key: string) =>
      request<{ day: number; items: Pick<Stop, 'id' | 'position' | 'version'>[] }>(tripPath(id) + '/stops:reorder', {
        method: 'POST', key, body: { day, items: stops.map((s, position) => ({ stopId: s.id, baseVersion: s.version, position })) },
      }),
    list: (query?: Pagination) => request<Page<Trip>>('/trips', { query }),
    get: (id: string) => request<Trip>(tripPath(id)),
    create: (body: Pick<Trip, 'id' | 'name' | 'startDate' | 'endDate' | 'timeZone'>, key: string) =>
      request<Trip>('/trips', { method: 'POST', body, key }),
    members: (id: string) => request<Page<Member>>(tripPath(id) + '/members'),
    stops: (id: string, query?: Pagination & { day?: number }) =>
      request<Page<Stop>>(tripPath(id) + '/stops', { query }),
  }
}
