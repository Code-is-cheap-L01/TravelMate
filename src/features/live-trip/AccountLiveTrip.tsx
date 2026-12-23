import { useMemo } from 'react'
import { Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useStore } from 'zustand'
import { Button, Page } from '../../shared/Primitives'
import { useAccount } from '../../store/AccountProvider'
import type { LocalChange } from '../../storage/account'
import { accountView } from '../trips/accountView'
import { LiveContent } from './LiveTrip'
import type { Draft } from './model'

type Props = { tripId: string; onHome: () => void; onBack: () => void }

export function AccountLiveTrip({ tripId, onHome, onBack }: Props) {
  const { engine, userId, online } = useAccount()!
  const data = useStore(engine.store, state => state.data)
  const view = useMemo(() => accountView(data, userId), [data, userId])
  const { trip, stops, owner, members, expenses, pendingExpenses, localPayload } = view
  if (trip?.id !== tripId || !owner || !stops.length) {
    return <SafeAreaView><Page>
      <Text>Chuyến đi không còn khả dụng hoặc chưa có điểm dừng.</Text>
      <Button label="Quay lại" onPress={onBack} />
    </Page></SafeAreaView>
  }
  async function save(change: LocalChange) {
    if (engine.store.getState().data?.selectedId !== tripId) throw Error('Chuyến đi đã thay đổi.')
    await engine.enqueue(change)
    if (online) void engine.sync()
  }

  const entries: Draft[] = expenses.flatMap(e => e.stopId ? [{
    stopId: e.stopId, name: e.title, amount: Number(localPayload(e.id)?.amountVnd ?? e.amountVnd),
    createdAt: e.occurredAt, tripKey: stops[0].createdAt,
  }] : [])
  for (const row of pendingExpenses) {
    const payload = row.mutation.payload
    if (typeof payload?.stopId === 'string') entries.push({
      stopId: payload.stopId, name: row.label, amount: Number(payload.amountVnd),
      createdAt: String(payload.occurredAt), tripKey: stops[0].createdAt,
    })
  }
  return <LiveContent onHome={onHome} onBack={onBack} trip={trip} payerId={owner.id}
    source={{ stops, change: async (stop, status) => {
      if (status === 'in_progress' && stops.some(s => s.id !== stop.id && s.status === 'in_progress')) {
        throw Error('Hãy hoàn thành hoặc bỏ qua chặng hiện tại trước.')
      }
      await save({ kind: 'status', stop, status })
    } }}
    ledger={{ entries, members: members.map(m => ({ id: m.id, name: m.displayName, isActive: m.status === 'active' })) }}
    retry={() => void engine.refreshSnapshot()}
    save={(stop, input) => save({ kind: 'expense', data: {
      tripId, stopId: stop.id, title: input.title, amountVnd: input.amountVnd, payerMemberId: input.payerMemberId,
    }, memberIds: input.splits.map(split => split.memberId) })} />
}
