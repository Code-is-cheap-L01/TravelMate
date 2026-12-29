import { accountView } from './accountView'
import { AccountOverview } from '../home/AccountOverview'
import { AccountExpenses } from '../expenses/AccountExpenses'
import { SyncPanel } from './SyncPanel'
import { TripDetailScreen } from './TripDetailScreen'
import { TripFormModal } from './components/TripFormModal'
import { JoinTripModal } from './components/JoinTripModal'
import { api } from '../../api'
import { uuid } from '../auth/storage'
import { useAuthStore } from '../../store/authStore'
import { useState } from 'react'
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useStore } from 'zustand'
import { useAccount } from '../../store/AccountProvider'
import { Button, Card, ChoiceChip, EmptyState, Page, PageHeading, StatusMessage } from '../../shared/pilot'
import { pilotTheme as t } from '../../shared/pilotTheme'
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
  const { width, fontScale } = useWindowDimensions()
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
  const detail = planning && !!trip && !!openLive
  const loadTitle = !online ? 'Chưa có dữ liệu trên máy' : syncing ? 'Đang tải chuyến đi…' :
    syncError ? 'Chưa tải được chuyến đi' : 'Đang kết nối…'
  const stackTools = fontScale > 1.25
  const offlineNote = 'Kết nối mạng để tải chuyến đi lần đầu. Bạn vẫn có thể tạo chuyến mới trong mục Chuyến đi.'
  const heading = home
    ? <PageHeading eyebrow={'Xin chào, ' + (name ?? '')} title="Chuyến đi của bạn" onProfile={openProfile} />
    : detail ? <View style={stackTools ? s.stack : s.tools}>
        <Button label="Tạo chuyến đi" icon={width >= 360 ? 'add' : undefined} variant="secondary" style={!stackTools && s.tool} onPress={() => setCreating(true)} />
        <Button label="Nhập mã mời" variant="quiet" style={!stackTools && s.tool} onPress={() => setJoining(true)} />
      </View> : planning ? <PageHeading eyebrow="Lên kế hoạch" title="Chuyến của tôi" /> : undefined

  return <Page scrollEnabled={!dragging}>
    {section === 'expenses' && <PageHeading eyebrow={trip?.name ?? 'Sổ chi tiêu'} title="Chi phí" />}
    <SyncPanel heading={heading} />
    {(home || detail) && snapshot && snapshot.trips.length > 1 && <ScrollView horizontal style={s.selector} showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.choices}>
      {snapshot.trips.map(item => <ChoiceChip key={item.id} label={item.name} selected={item.id === trip?.id}
        labelLines={1} style={{ maxWidth: Math.min(width, t.layout.maxContentWidth) * 0.65 }}
        disabled={busy} onPress={() => void run(() => engine.select(item.id))} />)}
    </ScrollView>}
    {planning && data && <>
      {!detail && <Card>
        {snapshot && !snapshot.trips.length && !pendingTrips.length && <EmptyState icon="trips"
          title="Bắt đầu chuyến đi đầu tiên"
          message="Chọn ngày, thêm điểm dừng và mời bạn đồng hành." />}
        <Button icon="add" label="Tạo chuyến đi" onPress={() => setCreating(true)} />
        <Button label="Nhập mã mời" icon="members" variant="secondary" onPress={() => setJoining(true)} />
      </Card>}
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
      {!detail && !!snapshot?.trips.length && <View style={s.stack}>
        {snapshot.trips.map(item => <Button key={item.id} label={item.name} icon="trips"
          variant="secondary" disabled={busy} onPress={() => void run(() => engine.select(item.id))} />)}
      </View>}
    </>}
    {!!problem && <StatusMessage tone="error" message={problem} />}
    {pendingTrips.map(row => <StatusMessage key={row.mutation.entityId} icon="pending"
      tone="warning" message={row.label + ' · Đã lưu trên máy · Đang chờ đồng bộ chuyến mới'} />)}
    {!snapshot && data && !pendingTrips.length && !creating && <Card>
      {online && (syncing || !syncError) ? <StatusMessage message={loadTitle} busy /> : (
        <View accessibilityLiveRegion="polite">
          <EmptyState icon={online ? 'error' : 'offline'} title={loadTitle}
            message={online ? 'Chọn “Đồng bộ ngay” để thử lại.' : offlineNote} />
        </View>
      )}
    </Card>}
    {section === 'expenses' && !trip && snapshot && !pendingTrips.length && <Card>
      <EmptyState icon="expenses" title="Bắt đầu chuyến đi đầu tiên"
        message="Tạo chuyến để sắp xếp điểm dừng và theo dõi chi phí của nhóm." />
      <Button label="Quản lý chuyến đi" onPress={openTrips} />
    </Card>}
    {home && (trip || (snapshot && !pendingTrips.length && !creating)) &&
      <AccountOverview view={view} openTrips={openTrips} openExpenses={openExpenses}
        addExpense={() => trip && setSheet({ tripId: trip.id })} />}
    {trip && <>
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
  tools: { flexDirection: 'row', gap: t.layout.inlineGap },
  tool: { flex: 1, minHeight: t.layout.minTouchSize, paddingHorizontal: t.spacing.xs, gap: t.spacing.xs },
  selector: { flexGrow: 0 },
  choices: { gap: t.layout.inlineGap, padding: t.spacing.xs },
  stack: { gap: t.layout.itemGap },
})
