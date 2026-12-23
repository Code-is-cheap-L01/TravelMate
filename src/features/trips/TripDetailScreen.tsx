import { useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { api } from '../../api'
import type { Stop, Trip } from '../../models'
import { Button, Card, SectionTitle } from '../../shared/Primitives'
import { SegmentTabs } from '../../shared/Navigation'
import { colors, spacing, typography } from '../../shared/theme'
import { useAccount } from '../../store/AccountProvider'
import { uuid } from '../auth/storage'
import type { AccountView } from './accountView'
import { dateRange } from './TripSummary'
import { getTripPhase, getTripPhaseLabel, getTripTotalDays, getDateForTripDay, sortStopsChronologically } from './itineraryValidation'
import { TripFormModal } from './components/TripFormModal'
import { StopFormModal } from './components/StopFormModal'
import { DraggableStopList } from './components/DraggableStopList'
import { ItineraryHourlyView } from './components/ItineraryHourlyView'
import { InviteMembersModal } from './components/InviteMembersModal'
import type { TripInvite } from './types'
import type { LocalChange } from '../../storage/account'

type Props = {
  view: AccountView
  trip: Trip
  save: (change: LocalChange) => Promise<void>
  openLive: (tripId: string) => void
  openExpenses: () => void
  charge: (stop: Stop) => void
  onDrag: (active: boolean) => void
}

export function TripDetailScreen({ view, trip, save, openLive, openExpenses, charge, onDrag }: Props) {
  const { engine, online, userId } = useAccount()!
  const { stops, pendingStops, pendingFor, owner, members, next } = view
  const [selectedDay, setDay] = useState(next?.day ?? 1)
  const [tab, setTab] = useState(0)
  const [editTrip, setEditTrip] = useState<Trip>()
  const [stopForm, setStopForm] = useState<{ trip: Trip; stop?: Stop }>()
  const [showMembers, setShowMembers] = useState(false)
  const [invite, setInvite] = useState<TripInvite | null>(null)
  const [deleting, setDeleting] = useState<Stop | Trip>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const days = getTripTotalDays(trip.startDate, trip.endDate)
  const day = Math.min(selectedDay, days)
  const today = stops.filter(stop => stop.day === day)
  const isOwner = owner?.role === 'owner'
  const waiting = !!pendingFor(trip.id)
  const hasPending = waiting || today.some(s => pendingFor(s.id)) || pendingStops.length > 0
  const canReorder = online && !hasPending && !busy && today.length > 1
  const activeMembers = members.filter(m => m.status === 'active')

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await action() } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được thay đổi.')
    } finally { setBusy(false) }
  }
  async function reorder(ordered: Stop[]) {
    if (!canReorder) return
    await run(async () => {
      try {
        await api.trips.reorder(trip.id, day, ordered, uuid())
        setTab(0)
      } finally { await engine.refreshSnapshot() }
    })
  }
  function editStop(stop: Stop) {
    if (pendingFor(stop.id)) return setError('Hãy đồng bộ điểm này trước khi sửa tiếp.')
    setStopForm({ trip, stop })
  }

  return <>
    <Card style={s.stack}>
      <SectionTitle title={trip.name} action={isOwner && !waiting ? 'Chỉnh sửa' : undefined} onAction={() => setEditTrip(trip)} />
      <Text style={s.note}>{getTripPhaseLabel(getTripPhase(trip.startDate, trip.endDate))} · {activeMembers.length} thành viên</Text>
      <Text style={s.note}>{dateRange(trip.startDate, trip.endDate)}</Text>
      <Button label="Thành viên và mã mời" variant="secondary" onPress={() => setShowMembers(true)} />
      {!!stops.length && <Button label={next ? 'Mở hành trình trực tiếp' : 'Xem lại tổng kết'} onPress={() => openLive(trip.id)} />}
    </Card>
    <View style={s.stack}>
      <SectionTitle title="Lịch trình" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.days}>
        {Array.from({ length: days }, (_, i) => <Button key={i} label={'Ngày ' + (i + 1)}
          variant={day === i + 1 ? 'primary' : 'secondary'} onPress={() => { setDay(i + 1); setTab(0); setError('') }} />)}
      </ScrollView>
      <Text style={s.note}>{getDateForTripDay(trip.startDate, day).split('-').reverse().join('/')} · {today.length} điểm dừng</Text>
      <SegmentTabs labels={['Theo chặng', 'Theo giờ', 'Sắp xếp']} selected={tab} onSelect={setTab} />
      {tab === 2 && (!canReorder
        ? <Text style={s.note}>Cần kết nối mạng và ít nhất hai điểm đã đồng bộ để sắp xếp.</Text>
        : <Button label="Xếp theo giờ" variant="secondary" onPress={() => void reorder(sortStopsChronologically(today))} />)}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {tab === 1 ? <ItineraryHourlyView stops={today} timeZone={trip.timeZone} onEdit={editStop} /> :
        <DraggableStopList stops={today} timeZone={trip.timeZone} reorderMode={tab === 2}
          disabled={busy || (tab === 2 && !canReorder)} onEdit={editStop} onCharge={charge} onRequestDelete={setDeleting}
          onChangeStatus={(stop, status) => run(() => save({ kind: 'status', stop, status }))}
          onDragActiveChange={onDrag} onReorder={reorder} />}
      {pendingStops.filter(row => row.mutation.payload?.day === day).map(row =>
        <Text key={row.mutation.entityId} style={s.note}>{row.label} · Chờ đồng bộ</Text>)}
      {!today.length && <Text style={s.note}>Bạn có thể thêm địa điểm, giờ ghé thăm và ghi chú cho ngày này.</Text>}
      <Button label="Thêm điểm dừng" disabled={waiting || busy} onPress={() => setStopForm({ trip })} />
      <Button label="Xem sổ chi phí" variant="secondary" onPress={openExpenses} />
    </View>
    {isOwner && <Button variant="quiet" label="Lưu trữ chuyến đi" disabled={waiting} onPress={() => setDeleting(trip)} />}
    {deleting && <Modal transparent animationType="fade" onRequestClose={() => setDeleting(undefined)}>
      <View style={s.overlay}><Card style={s.stack}>
          <Text style={s.warning}>{'day' in deleting ? 'Xóa điểm dừng' : 'Lưu trữ chuyến đi'} “{deleting.name}”?</Text>
          {!!pendingFor(deleting.id) && <Text style={s.note}>Hãy đồng bộ thay đổi trước khi xóa.</Text>}
          <Button label="Xác nhận" disabled={busy || !!pendingFor(deleting.id)} variant="danger" onPress={() => void run(async () => {
            await save('day' in deleting ? { kind: 'deleteStop', stop: deleting } : { kind: 'archive', trip: deleting })
            setDeleting(undefined)
          })} />
          <Button label="Hủy" variant="quiet" onPress={() => setDeleting(undefined)} />
      </Card></View>
    </Modal>}
    {editTrip && <TripFormModal visible editingTrip={editTrip} onClose={() => setEditTrip(undefined)}
      onSubmit={data => save({ kind: 'updateTrip', trip: editTrip, data })} />}
    {stopForm && <StopFormModal visible trip={stopForm.trip} defaultDay={day} editingStop={stopForm.stop ?? null}
      allStops={stops} onClose={() => setStopForm(undefined)} onRequestDelete={setDeleting}
      onSubmit={async data => {
        await save({ kind: 'saveStop', tripId: trip.id, stop: stopForm.stop, data })
        setDay(data.day)
        setTab(0)
      }} />}
    {showMembers && <InviteMembersModal visible trip={trip} members={members} currentUserId={userId}
      isOwner={isOwner} latestInvite={invite} onClose={() => setShowMembers(false)}
      onCreateInvite={async () => {
        const result = await api.trips.invite(trip.id, uuid())
        setInvite(result)
        return result
      }}
      onRevokeInvite={async id => { await api.trips.revoke(trip.id, id, uuid()); setInvite(null) }}
      onRemoveMember={async member => { await api.trips.remove(member, uuid()); await engine.refreshSnapshot() }}
      onTransferOwner={async id => { await api.trips.transfer(trip, id, uuid()); await engine.refreshSnapshot() }}
      onLeaveTrip={async () => { await api.trips.leave(trip.id, uuid()); await engine.refreshSnapshot() }} />}
  </>
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', backgroundColor: colors.scrim, padding: spacing.xl },
  stack: { gap: spacing.md },
  days: { gap: spacing.sm },
  note: { color: colors.muted, ...typography.body },
  warning: { color: colors.ink, ...typography.subtitle },
  error: { color: colors.danger, ...typography.body },
})
