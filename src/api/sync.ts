import type { Trip, Member, Expense, Stop } from '../models'
import type { Client, Pagination } from './client'

export interface Snapshot {
  snapshotId: string
  trips: Trip[]
  members: Member[]
  stops: Stop[]
  expenses: Expense[]
  changesCursor: string
  nextCursor: null
}

export interface Mutation {
  clientMutationId: string
  entityType: 'trip' | 'itineraryStop' | 'expense'
  entityId: string
  operation: 'create' | 'update' | 'delete'
  baseVersion: number | null
  dependsOn?: string[]
  payload?: Record<string, unknown>
}

interface Result {
  clientMutationId: string
  status: 'applied' | 'duplicate' | 'conflict' | 'rejected'
  entityId: string
  version?: number
  serverUpdatedAt?: string
  currentEntity?: { id: string; version: number; updatedAt?: string }
  error?: { code: string; message: string; fields?: Record<string, unknown> }
}

interface Change {
  cursor: string
  entityType: string
  entityId: string
  operation: string
  version: number
  updatedAt: string
  entity: unknown
}

export function syncApi(request: Client) {
  return {
    snapshot: () => request<Snapshot>('/sync/snapshot'),
    changes: (query?: Pagination) =>
      request<{ changes: Change[]; nextCursor: string; hasMore: boolean }>('/sync/changes', { query }),
    push: (deviceId: string, mutations: Mutation[]) =>
      request<{ results: Result[]; changesCursor: string }>('/sync', { method: 'POST', body: { deviceId, mutations } }),
  }
}
