import { create } from 'zustand'
import { initDatabase, loadAllAppData, updateActivityStatusWithQueue } from '../features/expenses/storage/database'
import { recordExpense } from '../features/expenses/recordExpense'
import type { ExpenseInput, LiveStopLink, LocalLedger, QueueItem } from '../features/expenses/localModels'

interface ExpenseState {
  ledger: LocalLedger | null
  error: string | null
  load: () => Promise<void>
  refresh: () => Promise<void>
  save: (tripId: string, input: ExpenseInput, link?: LiveStopLink) => Promise<void>
  updateActivity: (item: Extract<QueueItem, { entityType: 'itineraryStop' }>) => Promise<void>
}

// A refresh started before a write must never replace its result with old rows.
let pending: Promise<unknown> = Promise.resolve()
function serialize<T>(task: () => Promise<T>) {
  const result = pending.then(task)
  pending = result.catch(() => undefined)
  return result
}

export const useExpenseStore = create<ExpenseState>((set, get) => ({
  ledger: null,
  error: null,
  load: () => serialize(async () => {
    if (get().ledger && !get().error) return
    set({ error: null })
    try {
      await initDatabase()
      set({ ledger: await loadAllAppData() })
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Không thể mở sổ chi phí.' })
    }
  }),
  refresh: () => serialize(async () => {
    set({ ledger: await loadAllAppData(), error: null })
  }),
  save: (tripId, input, link) => serialize(async () => {
    const ledger = get().ledger
    if (!ledger || ledger.trip.id !== tripId) throw new Error('Khoản chi không thuộc chuyến đi này.')
    const { newExpense, queueItem } = await recordExpense(tripId, input, link)
    set({ ledger: {
      ...ledger,
      expenses: [{ ...newExpense, liveStop: link }, ...ledger.expenses],
      queue: [queueItem, ...ledger.queue],
    } })
  }),
  updateActivity: item => serialize(async () => {
    const ledger = get().ledger
    if (!ledger) throw new Error('Chưa mở sổ chi phí.')
    await updateActivityStatusWithQueue(item.entityId, item.payload.status, item)
    set({ ledger: {
      ...ledger,
      activities: ledger.activities.map(a => a.id === item.entityId
        ? { ...a, status: item.payload.status, version: a.version + 1 } : a),
      queue: [item, ...ledger.queue],
    } })
  }),
}))
