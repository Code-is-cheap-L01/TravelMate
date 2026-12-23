import { splitEquallyVnd } from '../expenses/utils/splitExpense.js'
import type { AccountData } from '../../storage/account'
import type { Stop } from '../../models'

export function accountView(data: AccountData | null, userId: string) {
  const snapshot = data?.snapshot
  const selected = snapshot?.trips.find(item => item.id === data?.selectedId)
  const outbox = data?.outbox ?? []
  const pendingFor = (id: string) => outbox.find(row => row.mutation.entityId === id)
  const localPayload = (id: string) => {
    const row = pendingFor(id)
    return row?.state === 'pending' ? row.mutation.payload : undefined
  }
  const trip = selected && { ...selected, ...localPayload(selected.id) }
  const members = snapshot?.members.filter(m => m.tripId === trip?.id) ?? []
  const owner = members.find(m => m.userId === userId && m.status === 'active')
  const stops = (snapshot?.stops ?? []).filter(s => s.tripId === trip?.id)
    .filter(s => !(pendingFor(s.id)?.state === 'pending' && pendingFor(s.id)?.mutation.operation === 'delete'))
    .map(stop => ({ ...stop, ...localPayload(stop.id) }))
    .sort((a,b) => a.day - b.day || a.position - b.position)
  const expenses = snapshot?.expenses.filter(e => e.tripId === trip?.id &&
    !(pendingFor(e.id)?.state === 'pending' && pendingFor(e.id)?.mutation.operation === 'delete')).sort((a,b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)) ?? []
  const pendingExpenses = outbox.filter(row => row.state === 'pending' &&
    row.mutation.entityType === 'expense' && !expenses.some(e => e.id === row.mutation.entityId) &&
    row.mutation.operation === 'create' && row.mutation.payload?.tripId === trip?.id)
  // All screens use the same expense rows, including offline edits and creations.
  const ledger = expenses.map(expense => {
    const amountVnd = Number(localPayload(expense.id)?.amountVnd ?? expense.amountVnd)
    const allocations = amountVnd === expense.amountVnd ? expense.allocations :
      splitEquallyVnd(amountVnd, expense.allocations.map(a => a.memberId))
    return { id: expense.id, title: expense.title, payerMemberId: expense.payerMemberId, stopId: expense.stopId,
      occurredAt: expense.occurredAt, amountVnd, allocations, expense: expense as typeof expense | null }
  })
  for (const row of pendingExpenses) {
    const payload = row.mutation.payload!
    const amountVnd = Number(payload.amountVnd)
    const ids = (payload.split as { memberIds: string[] }).memberIds
    ledger.push({ id: row.mutation.entityId, title: row.label, amountVnd, payerMemberId: String(payload.payerMemberId),
      stopId: typeof payload.stopId === 'string' ? payload.stopId : null, occurredAt: String(payload.occurredAt),
      allocations: splitEquallyVnd(amountVnd, ids), expense: null })
  }
  ledger.sort((a,b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
  const unsettled = outbox.some(r => r.mutation.entityType === 'expense' && r.mutation.payload?.tripId === trip?.id)
  const total = ledger.reduce((sum, e) => sum + e.amountVnd, 0)
  const status = (stop: Stop) => (localPayload(stop.id)?.status as Stop['status']) ?? stop.status
  const next = stops.find(stop => status(stop) === 'in_progress') ?? stops.find(stop => status(stop) === 'planned')
  const finished = stops.filter(stop => ['completed', 'skipped'].includes(status(stop))).length
  const count = ledger.length
  const pendingTrips = outbox.filter(row => row.state === 'pending' && row.mutation.entityType === 'trip' && row.mutation.operation === 'create')
  const pendingStops = outbox.filter(row => row.state === 'pending' && row.mutation.entityType === 'itineraryStop'
    && row.mutation.operation === 'create' && row.mutation.payload?.tripId === trip?.id)
  return { snapshot, trip, members, owner, stops, ledger, unsettled, pendingFor, total, status, next, finished, count, pendingTrips, pendingStops }
}

export type AccountView = ReturnType<typeof accountView>
