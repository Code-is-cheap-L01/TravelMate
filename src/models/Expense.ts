import type { Member } from './Member'
import type { Trip } from './Trip'
import type { Stop } from './Stop'

export interface Allocation {
  memberId: Member['id']
  amountVnd: number
}

export interface Expense {
  id: string
  tripId: Trip['id']
  stopId: Stop['id'] | null
  title: string
  amountVnd: number
  payerMemberId: Member['id']
  createdByMemberId: Member['id']
  allocations: Allocation[]
  occurredAt: string
  version: number
  createdAt: string
  updatedAt: string
}
