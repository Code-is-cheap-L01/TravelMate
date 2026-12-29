import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { api } from '../../api'
import type { Stop, Trip } from '../../models'
import { Button, Card, ChoiceChip, Icon, ModalSurface, SectionTitle, SegmentTabs, StatusMessage, StatusTag } from '../../shared/pilot'
import { pilotTheme as t } from '../../shared/pilotTheme'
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
  const pendingToday = pendingStops.filter(row => row.mutation.payload?.day === day)
  const isOwner = owner?.role === 'owner'
  const waiting = !!pendingFor(trip.id)
  const hasPending = waiting || today.some(s => pendingFor(s.id)) || pendingStops.length > 0
  const canReorder = online && !hasPending && !busy && today.length > 1
  const activeMembers = members.filter(m => m.status === 'active')
  const phase = getTripPhase(trip.startDate, trip.endDate)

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
    <Card style={s.summary}>
      <View style={s.row}>
        <Text accessibilityRole="header" style={s.title}>{trip.name}</Text>
        {isOwner && !waiting && <Button label="Chỉnh sửa" icon="edit" variant="quiet" style={s.edit} onPress={() => setEditTrip(trip)} />}
      </View>
      <View style={s.meta}>
        <StatusTag label={getTripPhaseLabel(phase)} tone={phase === 'ongoing' ? 'success' : 'info'} />
        <Text style={s.note}>{dateRange(trip.startDate, trip.endDate)}</Text>
      </View>
      <View style={s.row}>
        <View style={s.meta}>
          <Icon name="members" size="inline" color={t.color.supporting} />
          <Text style={s.note}>{activeMembers.length} thành viên</Text>
        </View>
        <Button label="Thành viên và mã mời" variant="quiet" style={s.edit} onPress={() => setShowMembers(true)} />
      </View>
      {!!stops.length && <Button label={next ? 'Mở hành trình trực tiếp' : 'Xem lại tổng kết'} icon="live" onPress={() => openLive(trip.id)} />}
    </Card>
    <View style={s.stack}>
      <SectionTitle title="Lịch trình" action="Xem sổ chi phí" onAction={openExpenses} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.days}>
        {Array.from({ length: days }, (_, i) => <ChoiceChip key={i} label={'Ngày ' + (i + 1)}
          style={s.day} selected={day === i + 1} onPress={() => { setDay(i + 1); setTab(0); setError('') }} />)}
      </ScrollView>
      <Text style={s.note}>{getDateForTripDay(trip.startDate, day).split('-').reverse().join('/')} · {today.length} điểm dừng</Text>
      <SegmentTabs labels={['Theo chặng', 'Theo giờ', 'Sắp xếp']} selected={tab} onSelect={setTab} />
      {tab === 2 && (busy ? <StatusMessage busy message="Đang lưu thứ tự…" /> : !canReorder
        ? <StatusMessage tone="warning" message={!online ? 'Kết nối mạng để sắp xếp lịch trình.'
          : hasPending ? 'Đợi đồng bộ các thay đổi trước khi sắp xếp.' : 'Cần ít nhất hai điểm dừng trong ngày để sắp xếp.'} />
        : <Button label="Xếp theo giờ" variant="secondary" onPress={() => void reorder(sortStopsChronologically(today))} />)}
      {!!error && <StatusMessage tone="error" message={error} />}
      {tab === 1 ? <ItineraryHourlyView stops={today} timeZone={trip.timeZone} onEdit={editStop} /> :
        <DraggableStopList stops={today} timeZone={trip.timeZone} reorderMode={tab === 2}
          disabled={busy || (tab === 2 && !canReorder)} onEdit={editStop} onCharge={charge} onRequestDelete={setDeleting}
          onChangeStatus={(stop, status) => run(() => save({ kind: 'status', stop, status }))}
          onDragActiveChange={onDrag} onReorder={reorder} />}
      {pendingToday.map(row =>
        <StatusMessage key={row.mutation.entityId} tone="warning" icon="pending" message={row.label + ' · Chờ đồng bộ'} />)}
      {!today.length && !pendingToday.length && <Text style={s.note}>
        {waiting ? 'Đợi đồng bộ chuyến đi trước khi thêm điểm.' : 'Thêm điểm dừng đầu tiên cho ngày ' + day + '. Bạn có thể chọn giờ và vị trí sau.'}
      </Text>}
      <Button label="Thêm điểm dừng" icon="add" variant={today.length ? 'secondary' : 'primary'}
        disabled={waiting || busy} onPress={() => setStopForm({ trip })} />
    </View>
    {isOwner && <Button variant="quiet" icon="archive" label="Lưu trữ chuyến đi" disabled={waiting} onPress={() => setDeleting(trip)} />}
    {deleting && <ModalSurface visible onRequestClose={() => setDeleting(undefined)}
      title={('day' in deleting ? 'Xóa điểm dừng' : 'Lưu trữ chuyến đi') + ' “' + deleting.name + '”?'}>
          {!!pendingFor(deleting.id) && <Text style={s.note}>Hãy đồng bộ thay đổi trước khi xóa.</Text>}
          <Button label="Xác nhận" loading={busy} disabled={!!pendingFor(deleting.id)} variant="danger" onPress={() => void run(async () => {
            await save('day' in deleting ? { kind: 'deleteStop', stop: deleting } : { kind: 'archive', trip: deleting })
            setDeleting(undefined)
          })} />
          <Button label="Hủy" variant="quiet" onPress={() => setDeleting(undefined)} />
    </ModalSurface>}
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
  stack: { gap: t.spacing.md },
  summary: { gap: t.spacing.sm, paddingTop: t.spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing.sm, flexWrap: 'wrap' },
  title: { ...t.text.screenTitle, color: t.color.text, flexShrink: 1 },
  edit: { minHeight: t.layout.minTouchSize, paddingHorizontal: 0, maxWidth: '100%' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, flexWrap: 'wrap' },
  days: { gap: t.spacing.sm, padding: t.spacing.xs, flexGrow: 1 },
  day: { minWidth: 88, flexBasis: 88, flexGrow: 1 },
  note: { color: t.color.supporting, ...t.text.supporting, flexShrink: 1 },
})
