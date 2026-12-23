import { accountView } from './accountView'
import { AccountOverview } from '../home/AccountOverview'
import { AccountExpenses } from '../expenses/AccountExpenses'
import { PageHeading } from '../../shared/Navigation'
import { SectionTitle } from '../../shared/Primitives'
import { SyncPanel } from './SyncPanel'
import { StopRow, dateRange } from './TripSummary'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useStore } from 'zustand'
import { useAccount } from '../../store/AccountProvider'
import { Button, Card, Page, TextField } from '../../shared/Primitives'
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
  openLedger?: () => void
  openDemo?: () => void
}

const date = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)

export function AccountScreen({ section, openProfile, openTrips, openExpenses, openDemo, openLedger }: Props) {
  const { engine, online, userId } = useAccount()!
  const data = useStore(engine.store, state => state.data)
  const [problem, setProblem] = useState('')
  const [name, setName] = useState('')
  const [start, setStart] = useState(date)
  const [end, setEnd] = useState(date)
  const [creating, setCreating] = useState(false)
  const [stopName, setStopName] = useState('')
  const [sheet, setSheet] = useState<{ tripId: string; stop?: Stop }>()
  const [busy, setBusy] = useState(false)
  const view = accountView(data, userId)
  const { snapshot, trip, members, owner, stops, pendingTrips, pendingStops, pendingFor, status } = view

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
  function createTrip() {
    const valid = (d: string) => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) &&
      new Date(d).toISOString().slice(0, 10) === d
    if (!valid(start) || !valid(end) || start > end) return setProblem('Kiểm tra ngày đi và ngày về.')
    void run(async () => {
      await save({ kind: 'trip', data: { name: name.trim(), startDate: start, endDate: end, timeZone: 'Asia/Ho_Chi_Minh' } })
      setName('')
      setCreating(false)
    })
  }
  const home = section === 'home'
  const planning = section === 'trips'

  return <Page>
    <PageHeading eyebrow={home ? 'TRAVELMATE' : planning ? 'LỊCH TRÌNH' : 'SỔ CHI TIÊU'}
      title={home ? 'Chuyến đi của bạn' : planning ? 'Chuyến đi' : 'Chi phí'} onProfile={openProfile} />
    <SyncPanel />
    {planning && data && <>
      <SectionTitle title="Chuyến của tôi" action={creating ? 'Hủy tạo chuyến' : 'Tạo chuyến đi'}
        onAction={() => { setCreating(!creating); setProblem('') }} />
      {creating && <Card style={s.stack}>
        <TextField label="Tên chuyến đi" placeholder="Tên chuyến đi" value={name} maxLength={80} onChangeText={setName} />
        <TextField label="Ngày đi (YYYY-MM-DD)" value={start} onChangeText={setStart} />
        <TextField label="Ngày về (YYYY-MM-DD)" value={end} onChangeText={setEnd} />
        <Text style={s.note}>Giờ Việt Nam · Đồng bộ chuyến mới trước khi thêm điểm dừng và chi phí.</Text>
        <Button label="Lưu chuyến đi" disabled={busy || !name.trim()} onPress={createTrip} />
      </Card>}
      {!!snapshot?.trips.length && <View style={s.stack}>
        {snapshot.trips.map(t => <Button key={t.id} label={(t.id === trip?.id ? '✓ ' : '') + t.name}
          variant={trip?.id === t.id ? 'primary' : 'secondary'} disabled={busy}
          onPress={() => void run(async () => { await engine.select(t.id); setStopName('') })} />)}
      </View>}
    </>}
    {!!problem && <Text accessibilityRole="alert" style={s.error}>{problem}</Text>}
    {pendingTrips.map(row => <Card key={row.mutation.entityId}>
      <Text style={s.name}>{row.label}</Text>
      <Text style={s.note}>Đã lưu trên máy · Đang chờ đồng bộ chuyến mới</Text>
    </Card>)}
    {!trip && data && !pendingTrips.length && !creating && <Card style={s.stack}>
      <Text style={s.name}>{snapshot ? 'Bắt đầu chuyến đi đầu tiên' : 'Chưa tải được chuyến đi'}</Text>
      <Text style={s.note}>Tạo chuyến để sắp xếp điểm dừng và theo dõi chi phí của nhóm.</Text>
      <Button label={planning ? 'Tạo chuyến đầu tiên' : 'Quản lý chuyến đi'} onPress={planning ? () => setCreating(true) : openTrips} />
    </Card>}
    {trip && <>
      {home && <AccountOverview view={view} openTrips={openTrips} openExpenses={openExpenses}
        addExpense={() => setSheet({ tripId: trip.id })} />}
      {planning && <>
        <View style={s.stack}>
          <SectionTitle title="Lịch trình" />
          <Text style={s.note}>{dateRange(trip.startDate, trip.endDate)} · {stops.length} điểm dừng</Text>
          {stops.map(stop => <Card key={stop.id} style={s.stack}>
            <StopRow title={'Ngày ' + stop.day + ' · ' + stop.name} status={status(stop)} />
            {pendingFor(stop.id) ? <Text style={s.note}>Chưa đồng bộ</Text> :
              <Button variant="secondary" disabled={busy} label={status(stop) === 'completed' ? 'Mở lại chặng' : 'Hoàn thành chặng'}
                onPress={() => void run(() => save({ kind: 'status', stop, status: status(stop) === 'completed' ? 'planned' : 'completed' }))} />}
            <Button label="Ghi chi phí tại đây" variant="quiet" disabled={!owner} onPress={() => setSheet({ tripId: trip.id, stop })} />
          </Card>)}
          {pendingStops.map(row => <Card key={row.mutation.entityId}>
            <Text style={s.name}>{row.label}</Text><Text style={s.note}>Đã lưu trên máy · Chờ đồng bộ</Text>
          </Card>)}
          <Card style={s.stack}>
            <TextField label="Điểm dừng ngày đầu" placeholder="Tên điểm dừng" value={stopName} maxLength={120} onChangeText={setStopName} />
            <Button label="Thêm điểm dừng" disabled={busy || !stopName.trim()} onPress={() => void run(async () => {
              await save({ kind: 'stop', tripId: trip.id, name: stopName.trim(), day: 1 })
              setStopName('')
            })} />
          </Card>
        </View>
        <Button label="Xem sổ chi phí" variant="secondary" onPress={openExpenses} />
      </>}
      {section === 'expenses' && <AccountExpenses key={trip.id} view={view} openTrips={openTrips} busy={busy}
        addExpense={() => setSheet({ tripId: trip.id })}
        updateAmount={(expense, amountVnd, done) => void run(async () => {
          await save({ kind: 'edit', expense, amountVnd })
          done()
        })} />}
    </>}
    {openLedger && <Button label="Sổ chi phí mẫu Đà Lạt" variant="quiet" onPress={openLedger} />}
    {openDemo && <Button label="Xem hành trình mẫu Đà Lạt" variant="quiet" onPress={openDemo} />}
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