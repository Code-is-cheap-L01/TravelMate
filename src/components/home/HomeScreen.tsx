import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../constants/theme';
import { apiBaseUrl } from '../../services/api';
import { useDemoTrip } from '../../hooks/useDemoTrip';
import { Button, Card, Page, SectionTitle } from '../shared/Primitives';

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
}

function formatDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

export function HomeScreen({ onOpenProfile }: { onOpenProfile: () => void }) {
  const { data, loading, error, reload } = useDemoTrip();

  return (
    <Page>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.greeting}>XIN CHÀO, AN 👋</Text>
          <Text style={styles.heading}>Chuyến đi của bạn</Text>
        </View>
        <Pressable onPress={onOpenProfile} style={styles.avatar}>
          <Text style={styles.avatarText}>A</Text>
        </Pressable>
      </View>

      {loading ? (
        <Card style={styles.stateCard}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={styles.stateTitle}>Đang tải dữ liệu chuyến đi...</Text>
          <Text style={styles.stateBody}>Đang kết nối với backend TravelMate.</Text>
        </Card>
      ) : error ? (
        <Card style={styles.stateCard}>
          <Text style={styles.errorIcon}>!</Text>
          <Text style={styles.stateTitle}>Chưa thể kết nối backend</Text>
          <Text style={styles.stateBody}>{error}</Text>
          <Text selectable style={styles.apiAddress}>{apiBaseUrl}</Text>
          <Button label="Thử kết nối lại" onPress={() => void reload()} />
        </Card>
      ) : data ? (
        <>
          <Card style={styles.tripCard}>
            <View style={styles.tripCardTop}>
              <View style={styles.tripIcon}><Text style={styles.tripIconText}>⌖</Text></View>
              <Text style={styles.tripBadge}>CHUYẾN ĐI SẮP TỚI</Text>
            </View>
            <Text style={styles.tripName}>{data.trip.name}</Text>
            <Text style={styles.tripDates}>
              {formatDate(data.trip.startDate)} — {formatDate(data.trip.endDate)}
            </Text>
            <View style={styles.tripDivider} />
            <View style={styles.tripFooter}>
              <Text style={styles.memberCount}>♧  {data.members.length} thành viên</Text>
              <Text style={styles.tripVersion}>Đã đồng bộ · v{data.trip.version}</Text>
            </View>
          </Card>

          <View style={styles.section}>
            <SectionTitle title="Lịch trình" action="Làm mới" onAction={() => void reload()} />
            <Card style={styles.listCard}>
              {data.stops.map((stop, index) => (
                <View key={stop.id} style={styles.stopRow}>
                  <View style={styles.stopTime}>
                    <Text style={styles.stopDay}>NGÀY {stop.dayNumber}</Text>
                    <View style={styles.timeline}>
                      <View style={styles.timelineDot} />
                      {index < data.stops.length - 1 ? <View style={styles.timelineLine} /> : null}
                    </View>
                  </View>
                  <View style={styles.stopDetails}>
                    <Text style={styles.stopName}>{stop.name}</Text>
                    <Text style={styles.stopStatus}>
                      {stop.scheduledAt
                        ? new Date(stop.scheduledAt).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: data.trip.timeZone,
                          })
                        : 'Chưa lên giờ'}
                    </Text>
                  </View>
                </View>
              ))}
            </Card>
          </View>

          <View style={styles.section}>
            <SectionTitle title="Chi phí gần đây" />
            <Card style={styles.listCard}>
              {data.expenses.map((expense) => {
                const payer = data.members.find(
                  (member) => member.id === expense.payerMemberId,
                );
                return (
                  <View key={expense.id} style={styles.expenseRow}>
                    <View style={styles.expenseIcon}><Text>↗</Text></View>
                    <View style={styles.expenseDetails}>
                      <Text style={styles.stopName}>{expense.title}</Text>
                      <Text style={styles.stopStatus}>Trả bởi {payer?.displayName ?? 'thành viên'}</Text>
                    </View>
                    <Text style={styles.amount}>{formatVnd(Number(expense.amountVnd))}</Text>
                  </View>
                );
              })}
            </Card>
          </View>
        </>
      ) : null}

      <Text style={styles.footerNote}>Dữ liệu chuyến đi được tải từ PostgreSQL qua API.</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  topBar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  greeting: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.3 },
  heading: { color: colors.ink, fontSize: 25, fontWeight: '900', marginTop: 6 },
  avatar: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  avatarText: { color: colors.primaryDark, fontSize: 18, fontWeight: '800' },
  tripCard: { backgroundColor: colors.primary, borderColor: colors.primary, gap: 12 },
  tripCardTop: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  tripIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 13,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  tripIconText: { color: '#FFFFFF', fontSize: 24 },
  tripBadge: { color: '#D5F2ED', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
  tripName: { color: '#FFFFFF', fontSize: 23, fontWeight: '900', marginTop: 8 },
  tripDates: { color: '#D5F2ED', fontSize: 13 },
  tripDivider: { backgroundColor: 'rgba(255,255,255,0.25)', height: 1, marginVertical: 6 },
  tripFooter: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  memberCount: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  tripVersion: { color: '#D5F2ED', fontSize: 11 },
  section: { gap: 12 },
  listCard: { paddingBottom: 8, paddingTop: 8 },
  stopRow: { flexDirection: 'row', minHeight: 72 },
  stopTime: { alignItems: 'center', width: 58 },
  stopDay: { color: colors.primary, fontSize: 9, fontWeight: '800' },
  timeline: { alignItems: 'center', flex: 1, paddingTop: 8, width: 12 },
  timelineDot: { backgroundColor: colors.primary, borderRadius: 6, height: 10, width: 10 },
  timelineLine: { backgroundColor: colors.border, flex: 1, width: 2 },
  stopDetails: { flex: 1, justifyContent: 'center', paddingBottom: 14, paddingLeft: 10 },
  stopName: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  stopStatus: { color: colors.muted, fontSize: 11, marginTop: 4 },
  expenseRow: { alignItems: 'center', borderBottomColor: colors.border, borderBottomWidth: 1, flexDirection: 'row', gap: 11, minHeight: 66 },
  expenseIcon: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 12, height: 38, justifyContent: 'center', width: 38 },
  expenseDetails: { flex: 1 },
  amount: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  stateCard: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  stateTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  stateBody: { color: colors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  apiAddress: { color: colors.primaryDark, fontSize: 12, textAlign: 'center' },
  errorIcon: { alignItems: 'center', backgroundColor: colors.dangerSoft, borderRadius: 20, color: colors.danger, fontSize: 22, fontWeight: '900', overflow: 'hidden', padding: 8, textAlign: 'center', width: 40 },
  footerNote: { color: colors.muted, fontSize: 11, textAlign: 'center' },
});
