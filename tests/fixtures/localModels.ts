import type { ExpenseInput } from '../../src/features/expenses/types'
import type { Expense, Member, Stop, Trip } from '../../src/models'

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
