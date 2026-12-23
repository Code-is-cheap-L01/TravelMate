import { useEffect, useMemo } from 'react'
import { useExpenseStore } from '../../store/expenseStore'
import type { ExpenseInput } from '../expenses/localModels'
import type { Stop } from './model'

export function useLiveExpenses(firstStop: Stop) {
  const { tripId, createdAt: tripKey } = firstStop
  const { ledger, error, load, save } = useExpenseStore()
  useEffect(() => { void load() }, [load])
  const current = useMemo(() => {
    if (!ledger || ledger.trip.id !== tripId) return undefined
    const entries = ledger.expenses.flatMap(expense => {
      const link = expense.liveStop
      if (!link || link.tripKey !== tripKey || expense.tripId !== tripId) return []
      return [{ ...link, name: expense.title, amount: expense.amountVnd, createdAt: expense.occurredAt }]
    })
    return { members: ledger.members, entries }
  }, [ledger, tripId, tripKey])

  return {
    ledger: current,
    failed: !!error || (!!ledger && !current),
    retry: load,
    save: async (stop: Stop, payload: ExpenseInput) => {
      if (stop.tripId !== tripId) throw new Error('Điểm dừng không thuộc chuyến đi này.')
      await save(tripId, payload, { tripKey, stopId: stop.id })
    },
  }
}
