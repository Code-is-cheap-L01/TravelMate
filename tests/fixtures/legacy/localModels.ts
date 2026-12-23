import type { Allocation, Expense, Member, Stop, Trip } from '../../../src/models'

// The existing SQLite schema and pending queue still use activityId and splits.
export type ExpenseInput = Pick<Expense, 'title' | 'amountVnd' | 'payerMemberId'> & {
  activityId: string | null
  activityName: string
  splits: Allocation[]
  entryDurationMs: number
}

export type LocalExpense = ExpenseInput & Pick<Expense, 'id' | 'tripId' | 'occurredAt'> & {
  liveStop?: LiveStopLink
  syncStatus: 'pending' | 'synced' | 'conflict' | 'failed'
}

export type LocalMember = Pick<Member, 'id'> & {
  name: Member['displayName']
  isActive: boolean
  bankBin: string
  bankShortName: string
  accountNumber: string
  accountName: string
}

export type LiveStopLink = { tripKey: string; stopId: Stop['id'] }

export type LocalTrip = Pick<Trip, 'id' | 'name'> & { tripCode: string; dateRange: string }

export type LocalActivity = Pick<Stop, 'id' | 'tripId' | 'position' | 'name' | 'status' | 'version'> & {
  dayNumber: Stop['day']
  timeLabel: string
  locationNote: string
}

export type QueueItem = {
  mutationId: string
  entityId: string
  status: 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict' | 'resolved_discarded'
  retryCount: number
  nextRetryAtMs: number
  lastError: string | null
  createdAtMs: number
  updatedAtMs: number
} & (
  | { entityType: 'expense'; operation: 'create'; payload: LocalExpense; baseVersion: null }
  | { entityType: 'itineraryStop'; operation: 'update'; payload: Pick<Stop, 'status'>; baseVersion: number }
)

export interface LocalLedger {
  trip: LocalTrip
  members: LocalMember[]
  activities: LocalActivity[]
  expenses: LocalExpense[]
  queue: QueueItem[]
}
