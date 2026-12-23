import type { TripInput, NormalizedStopPayload } from '../features/trips/types'
import type { Mutation, Snapshot } from '../api/sync'
import type { Expense, Stop, Trip } from '../models'

export type Pending = {
  mutation: Mutation
  label: string
  state: 'pending' | 'conflict' | 'rejected'
  unsentStatus?: boolean
  error?: string
  serverVersion?: number
}
export type Preferences = { interests?: string[]; alerts?: boolean; background?: boolean }
export type AccountData = Preferences & {
  deviceId: string
  snapshot: Snapshot | null
  selectedId: string | null
  outbox: Pending[]
  syncedAt: number | null
}

export interface Sqlite {
  execAsync(sql: string): Promise<void>
  getFirstAsync<T>(sql: string, ...args: string[]): Promise<T | null>
  runAsync(sql: string, ...args: string[]): Promise<unknown>
}

// Atomic checkpoint per account. The outbox payload doubles as the local edit.
export function accountRepository(db: Sqlite, scope: string) {
  return {
    async read(): Promise<AccountData | null> {
      await db.execAsync('CREATE TABLE IF NOT EXISTS account_cache (scope TEXT PRIMARY KEY, data TEXT NOT NULL)')
      const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM account_cache WHERE scope = ?', scope)
      return row ? JSON.parse(row.data) : null
    },
    async write(data: AccountData) {
      await db.runAsync('INSERT OR REPLACE INTO account_cache(scope, data) VALUES (?, ?)', scope, JSON.stringify(data))
    },
  }
}

export type LocalChange =
  | { kind: 'updateTrip'; trip: Trip; data: TripInput }
  | { kind: 'archive'; trip: Trip }
  | { kind: 'saveStop'; tripId: string; stop?: Stop; data: NormalizedStopPayload }
  | { kind: 'deleteStop'; stop: Stop }
  | { kind: 'trip'; data: Pick<Trip, 'name' | 'startDate' | 'endDate' | 'timeZone'> }
  | { kind: 'stop'; tripId: string; name: string; day: number }
  | { kind: 'status'; stop: Stop; status: Stop['status'] }
  | { kind: 'expense'; data: Pick<Expense, 'tripId' | 'title' | 'amountVnd' | 'payerMemberId' | 'stopId'>; memberIds: string[] }
  | { kind: 'deleteExpense'; expense: Expense }
  | { kind: 'edit'; expense: Expense; amountVnd: number }

export function pendingChange(change: LocalChange, uuid: () => string): Pending {
  const clientMutationId = uuid()
  function create(entityType: Mutation['entityType'], label: string, payload: Record<string, unknown>): Pending {
    return { label, state: 'pending', mutation: {
      clientMutationId, entityType, operation: 'create', entityId: uuid(), baseVersion: null, payload,
    } }
  }
  switch (change.kind) {
    case 'updateTrip':
    case 'archive': return {
      state: 'pending', label: change.kind === 'archive' ? 'Lưu trữ · ' + change.trip.name : change.data.name,
      mutation: { clientMutationId, entityType: 'trip', entityId: change.trip.id, baseVersion: change.trip.version,
        operation: change.kind === 'archive' ? 'delete' : 'update',
        payload: change.kind === 'archive' ? {} : { ...change.data } },
    }
    case 'saveStop':
    case 'deleteStop': {
      const payload = change.kind === 'saveStop' ? { ...change.data, tripId: change.tripId } : { tripId: change.stop.tripId }
      if (change.kind === 'saveStop' && !change.stop) return create('itineraryStop', change.data.name, payload)
      const stop = change.stop!
      return {
        state: 'pending', label: change.kind === 'deleteStop' ? 'Xóa · ' + stop.name : change.data.name,
        mutation: { clientMutationId, entityType: 'itineraryStop', entityId: stop.id, baseVersion: stop.version,
          operation: change.kind === 'deleteStop' ? 'delete' : 'update', payload },
      }
    }
    case 'trip': return create('trip', change.data.name, change.data)
    case 'stop': return create('itineraryStop', change.name, {
      tripId: change.tripId, name: change.name, day: change.day,
    })
    case 'expense': return create('expense', change.data.title, {
      ...change.data, occurredAt: new Date().toISOString(),
      split: { mode: 'equal', memberIds: change.memberIds },
    })
    case 'deleteExpense': return {
      state: 'pending', label: 'Xóa · ' + change.expense.title, mutation: {
        clientMutationId, entityType: 'expense', operation: 'delete',
        entityId: change.expense.id, baseVersion: change.expense.version, payload: { tripId: change.expense.tripId },
      },
    }
    case 'edit': return {
      state: 'pending', label: change.expense.title, mutation: {
        clientMutationId, entityType: 'expense', operation: 'update',
        entityId: change.expense.id, baseVersion: change.expense.version,
        payload: { tripId: change.expense.tripId, amountVnd: change.amountVnd },
      },
    }
    case 'status': return {
      unsentStatus: true,
      state: 'pending', label: change.stop.name, mutation: {
        clientMutationId, entityType: 'itineraryStop', operation: 'update',
        entityId: change.stop.id, baseVersion: change.stop.version,
        payload: { tripId: change.stop.tripId, status: change.status },
      },
    }
  }
}
