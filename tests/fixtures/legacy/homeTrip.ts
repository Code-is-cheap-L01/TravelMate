import type { Trip, Member, Stop, Expense } from '../../../src/models'

// /v1/demo/trip returns projections, not full versioned entities.
export interface DemoTrip {
  trip: Omit<Trip, 'createdAt' | 'updatedAt'>
  members: Pick<Member, 'id' | 'displayName' | 'role'>[]
  stops: Pick<Stop, 'id' | 'name' | 'day' | 'position' | 'scheduledAt' | 'status'>[]
  expenses: Pick<Expense, 'id' | 'title' | 'amountVnd' | 'payerMemberId' | 'occurredAt' | 'allocations'>[]
}

type DemoResponse = Pick<DemoTrip, 'trip' | 'expenses'> & {
  members: (Pick<Member, 'id' | 'displayName'> & { isOwner: boolean })[]
  stops: (Omit<DemoTrip['stops'][number], 'day'> & { dayNumber: number })[]
}

export function mapDemoTrip(data: DemoResponse): DemoTrip {
  return {
    trip: data.trip,
    members: data.members.map(({ id, displayName, isOwner }) => ({
      id, displayName, role: isOwner ? 'owner' : 'member',
    })),
    stops: data.stops.map(({ id, name, dayNumber, position, scheduledAt, status }) => ({
      id, name, day: dayNumber, position, scheduledAt, status,
    })),
    expenses: data.expenses,
  }
}
