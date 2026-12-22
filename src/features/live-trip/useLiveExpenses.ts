import { useEffect, useState } from 'react'
import { initDatabase, loadAllAppData, loadLiveExpenses } from '../expenses/storage/database'
import { recordExpense } from '../expenses/recordExpense'
import { SEED_TRIP } from '../expenses/storage/seedData'
import type { Draft, Stop } from './model'

type Ledger = { members: { id: string; name: string; isActive: boolean }[]; entries: Draft[] }

export function useLiveExpenses(tripKey: string) {
  const [ledger, setLedger] = useState<Ledger>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)

  useEffect(() => {
    let active = true
    setLedger(undefined)
    setFailed(false)
    async function load() {
      await initDatabase()
      const { trip, members } = await loadAllAppData()
      // The temporary itinerary belongs only to the local Đà Lạt demo.
      if (trip.id !== SEED_TRIP.id) throw new Error('Unexpected trip')
      const entries = await loadLiveExpenses(tripKey)
      if (active) setLedger({ members, entries })
    }
    load().catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [tripKey, attempt])

  async function save(stop: Stop, payload: Parameters<typeof recordExpense>[1]) {
    const link = { tripKey, stopId: stop.id }
    const { newExpense } = await recordExpense(SEED_TRIP.id, payload, link)
    const entry = { ...link, name: newExpense.title, amount: newExpense.amountVnd, createdAt: newExpense.occurredAt }
    setLedger(prev => prev && { ...prev, entries: [entry, ...prev.entries] })
  }

  return { ledger, failed, save, retry: () => retry(n => n + 1) }
}
