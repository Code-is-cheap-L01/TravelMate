import { accountView } from './accountView'
import { AccountOverview } from '../home/AccountOverview'
import { AccountExpenses } from '../expenses/AccountExpenses'
import { PageHeading } from '../../shared/Navigation'
import Ionicons from '@expo/vector-icons/Ionicons'
import { SectionTitle } from '../../shared/Primitives'
import { SyncPanel } from './SyncPanel'
import { TripDetailScreen } from './TripDetailScreen'
import { TripFormModal } from './components/TripFormModal'
import { JoinTripModal } from './components/JoinTripModal'
import { api } from '../../api'
import { uuid } from '../auth/storage'
import { useAuthStore } from '../../store/authStore'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useStore } from 'zustand'
import { useAccount } from '../../store/AccountProvider'
import { Button, Card, Page } from '../../shared/Primitives'
import { colors, spacing, typography } from '../../shared/theme'
import type { Stop } from '../../models'
import type { LocalChange } from '../../storage/account'
import type { ExpenseInput } from '../expenses/localModels'
import ExpenseBottomSheet from '../expenses/ExpenseBottomSheet'

type Props = {
  section: 'home' | 'trips' | 'expenses'
  openTrips: () => void
  openExpenses: () => void
  openProfile?: () => void
  openLive?: (tripId: string) => void
  code?: string
  clearCode?: () => void
}


export function AccountScreen({ section, openLive, code, clearCode, openProfile, openTrips, openExpenses }: Props) {
  const { engine, online, userId } = useAccount()!
  const syncing = useStore(engine.store, state => state.syncing)
  const syncError = useStore(engine.store, state => state.error)
  const name = useAuthStore(state => state.session?.user.displayName)
  const data = useStore(engine.store, state => state.data)
  const [problem, setProblem] = useState('')
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [sheet, setSheet] = useState<{ tripId: string; stop?: Stop }>()
  const [busy, setBusy] = useState(false)
  const view = accountView(data, userId)
  const { snapshot, trip, members, owner, pendingTrips } = view

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setProblem('')
    try { await action() } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Không lưu được trên thiết bị.')
    } finally { setBusy(false) }
  }
  async function save(change: LocalChange) {
    await engine.enqueue(change)
    if (online) void engine.sync()
  }
  const home = section === 'home'
  const planning = section === 'trips'

  return <Page scrollEnabled={!dragging}>
    <PageHeading eyebrow={home ? 'Xin chào, ' + (name ?? '') : planning ? 'LỊCH TRÌNH' : 'SỔ CHI TIÊU'}
      title={home ? 'Chuyến đi của bạn' : planning ? 'Chuyến đi' : 'Chi phí'} onProfile={openProfile} />
    <SyncPanel />
    {home && snapshot && snapshot.trips.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: spacing.sm }}>
      {snapshot.trips.map(t => <Button key={t.id} label={t.name} variant={t.id === trip?.id ? 'primary' : 'secondary'}
        disabled={busy} onPress={() => void run(() => engine.select(t.id))} />)}
    </ScrollView>}
    {planning && data && <>
      <SectionTitle title="Chuyến của tôi" action={snapshot && !snapshot.trips.length && !pendingTrips.length ? undefined : "Tạo chuyến đi"} onAction={() => setCreating(true)} />
      <Button label="Nhập mã mời" variant="secondary" onPress={() => setJoining(true)} />
      {creating && <TripFormModal visible editingTrip={null} onClose={() => setCreating(false)}
        onSubmit={data => save({ kind: 'trip', data })} />}
      {(joining || !!code) && <JoinTripModal visible initialCode={code}
        onClose={() => { setJoining(false); clearCode?.() }}
        onJoin={async inviteCode => {
          const member = await api.trips.accept(inviteCode, uuid())
          await engine.refreshSnapshot()
          if (engine.store.getState().data?.snapshot?.trips.some(item => item.id === member.tripId)) {
            await engine.select(member.tripId)
          } else {
            setProblem('Bạn đã tham gia. Hãy đồng bộ lại để tải chuyến đi.')
          }
        }} />}
      {!!snapshot?.trips.length && <View style={s.stack}>
        {snapshot.trips.map(t => <Button key={t.id} label={(t.id === trip?.id ? '✓ ' : '') + t.name}
          variant={trip?.id === t.id ? 'primary' : 'secondary'} disabled={busy}
          onPress={() => void run(() => engine.select(t.id))} />)}
      </View>}
    </>}
    {!!problem && <Text accessibilityRole="alert" style={s.error}>{problem}</Text>}
    {pendingTrips.map(row => <Card key={row.mutation.entityId}>
      <Text style={s.name}>{row.label}</Text>
      <Text style={s.note}>Đã lưu trên máy · Đang chờ đồng bộ chuyến mới</Text>
    </Card>)}
    {!snapshot && data && !pendingTrips.length && !creating && <Card style={s.stack}>
      <Ionicons name={online ? 'cloud-download-outline' : 'cloud-offline-outline'} size={30} color={colors.primaryDark} />
      <Text accessibilityLiveRegion="polite" style={s.name}>{!online ? 'Chưa có dữ liệu trên máy' :
        syncing ? 'Đang tải chuyến đi…' : syncError ? 'Chưa tải được chuyến đi' : 'Đang kết nối…'}</Text>
      {!online && <Text style={s.note}>Kết nối mạng để tải chuyến đi lần đầu. Bạn vẫn có thể tạo chuyến mới trong mục Chuyến đi.</Text>}
    </Card>}
    {!trip && snapshot && !pendingTrips.length && !creating && <Card style={s.stack}>
      <Ionicons name="map-outline" size={32} color={colors.primaryDark} />
      <Text style={s.name}>Bắt đầu chuyến đi đầu tiên</Text>
      <Text style={s.note}>Tạo chuyến để sắp xếp điểm dừng và theo dõi chi phí của nhóm.</Text>
      <Button label={planning ? 'Tạo chuyến đi' : 'Quản lý chuyến đi'} onPress={planning ? () => setCreating(true) : openTrips} />
    </Card>}
    {trip && <>
      {home && <AccountOverview view={view} openTrips={openTrips} openExpenses={openExpenses}
        addExpense={() => setSheet({ tripId: trip.id })} />}
      {planning && openLive && <TripDetailScreen key={trip.id} trip={trip} view={view} save={save}
        openLive={openLive} openExpenses={openExpenses} onDrag={setDragging}
        charge={stop => setSheet({ tripId: trip.id, stop })} />}
      {section === 'expenses' && <AccountExpenses key={trip.id} view={view} openTrips={openTrips} busy={busy}
        addExpense={() => setSheet({ tripId: trip.id })}
        removeExpense={(expense, done) => void run(async () => {
          await save({ kind: 'deleteExpense', expense })
          done()
        })}
        updateAmount={(expense, amountVnd, done) => void run(async () => {
          await save({ kind: 'edit', expense, amountVnd })
          done()
        })} />}
    </>}
    {trip && sheet?.tripId === trip.id && <ExpenseBottomSheet visible activity={sheet.stop}
      defaultPayerId={owner?.id} members={members.map(m => ({ id: m.id, name: m.displayName, isActive: m.status === 'active' }))}
      onClose={() => setSheet(undefined)} onSave={async (input: ExpenseInput) => {
        await save({ kind: 'expense', data: { tripId: trip.id, title: input.title, amountVnd: input.amountVnd,
          payerMemberId: input.payerMemberId, stopId: input.activityId }, memberIds: input.splits.map(a => a.memberId) })
        setSheet(undefined)
      }} />}
  </Page>
}

const s = StyleSheet.create({
  stack: { gap: spacing.md },
  name: { ...typography.subtitle, color: colors.ink },
  note: { ...typography.body, color: colors.muted },
  error: { ...typography.body, color: colors.danger },
})