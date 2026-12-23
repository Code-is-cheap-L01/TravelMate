import type { Session, Tokens } from '../../src/api/auth'
import type { Snapshot, Mutation } from '../../src/api/sync'
import type { GuestAuthResponse, RefreshAuthResponse } from '../../backend/src/modules/auth/auth.service'
import type { SyncService, SyncMutationInput } from '../../backend/src/modules/sync/sync.service'
import type { User, Trip, Member, Stop, Expense } from '../../src/models'
import type { UserProfileResponse } from '../../backend/src/modules/auth/auth.service'
import type { TripDto, TripMemberDto } from '../../backend/src/modules/trip/trip.service'
import type { StopDto } from '../../backend/src/modules/stop/stop.service'
import type { ExpenseDto } from '../../backend/src/modules/expense/expense.service'

// Keep backend code outside the Expo project. Check both directions, including optional keys.
type Same<A, B> = [A, keyof A] extends [B, keyof B]
  ? [B, keyof B] extends [A, keyof A] ? true : false
  : false
type Assert<T extends true> = T
export type Contracts = [
  Assert<Same<User, UserProfileResponse>>,
  Assert<Same<Session, GuestAuthResponse>>,
  Assert<Same<Tokens, RefreshAuthResponse>>,
  Assert<Same<Mutation, SyncMutationInput>>,
  Assert<Same<Snapshot, Awaited<ReturnType<SyncService['getSnapshot']>>>>,
  Assert<Same<Trip, TripDto>>,
  Assert<Same<Member, TripMemberDto>>,
  Assert<Same<Stop, StopDto>>,
  Assert<Same<Expense, ExpenseDto>>,
]
