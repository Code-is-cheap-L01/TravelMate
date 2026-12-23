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
  const expenses = snapshot?.expenses.filter(e => e.tripId === trip?.id).sort((a,b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)) ?? []
  const pendingExpenses = outbox.filter(row => row.state === 'pending' &&
    row.mutation.entityType === 'expense' && !expenses.some(e => e.id === row.mutation.entityId) &&
    row.mutation.operation === 'create' && row.mutation.payload?.tripId === trip?.id)
  const total = expenses.reduce((sum, e) => sum + Number(localPayload(e.id)?.amountVnd ?? e.amountVnd), 0)
    + pendingExpenses.reduce((sum, row) => sum + Number(row.mutation.payload?.amountVnd), 0)
  const status = (stop: Stop) => (localPayload(stop.id)?.status as Stop['status']) ?? stop.status
  const next = stops.find(stop => status(stop) === 'in_progress') ?? stops.find(stop => status(stop) === 'planned')
  const finished = stops.filter(stop => ['completed', 'skipped'].includes(status(stop))).length
  const count = expenses.length + pendingExpenses.length
  const pendingTrips = outbox.filter(row => row.state === 'pending' && row.mutation.entityType === 'trip' && row.mutation.operation === 'create')
  const pendingStops = outbox.filter(row => row.state === 'pending' && row.mutation.entityType === 'itineraryStop'
    && row.mutation.operation === 'create' && row.mutation.payload?.tripId === trip?.id)
  return { snapshot, trip, members, owner, stops, expenses, pendingFor, localPayload,
    pendingExpenses, total, status, next, finished, count, pendingTrips, pendingStops }
}

export type AccountView = ReturnType<typeof accountView>
