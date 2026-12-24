import { track } from '../../monitoring/metrics'
import { useEffect, useMemo } from 'react'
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
  useEffect(() => { track('live_trip_opened') }, [])
  const { engine, userId, online } = useAccount()!
  const data = useStore(engine.store, state => state.data)
  const view = useMemo(() => accountView(data, userId), [data, userId])
  const { trip, stops, owner, members, ledger } = view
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

  const entries: Draft[] = ledger.flatMap(e => e.stopId ? [{
    stopId: e.stopId, name: e.title, amount: e.amountVnd,
    createdAt: e.occurredAt, tripKey: stops[0].createdAt,
  }] : [])
  return <LiveContent onHome={onHome} onBack={onBack} trip={trip} payerId={owner.id}
    source={{ stops, change: async (stop, status) => {
      if (status === 'in_progress' && stops.some(s => s.id !== stop.id && s.status === 'in_progress')) {
        throw Error('Hãy hoàn thành hoặc bỏ qua chặng hiện tại trước.')
      }
      await save({ kind: 'status', stop, status })
      track('stop_changed', { status })
    } }}
    ledger={{ entries, total: view.total, members: members.map(m => ({ id: m.id, name: m.displayName, isActive: m.status === 'active' })) }}
    save={(stop, input) => save({ kind: 'expense', data: {
      tripId, stopId: stop.id, title: input.title, amountVnd: input.amountVnd, payerMemberId: input.payerMemberId,
    }, memberIds: input.splits.map(split => split.memberId) })} />
}
