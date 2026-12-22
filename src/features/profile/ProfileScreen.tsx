import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../shared/theme';
import { Button, Card, Page, SectionTitle } from '../../shared/Primitives';

export function ProfileScreen({ onSettings }: { onSettings: () => void }) {
  return (
    <Page>
      <Text style={styles.title}>Hồ sơ cá nhân</Text>
      <Card style={styles.profileCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>A</Text></View>
        <Text style={styles.name}>An Nguyễn</Text>
        <Text style={styles.email}>Tài khoản khách · dữ liệu mẫu</Text>
        <View style={styles.memberBadge}><Text style={styles.badgeText}>✦  Thành viên TravelMate</Text></View>
      </Card>
      <View style={styles.section}>
        <SectionTitle title="Thông tin của bạn" />
        <Card style={styles.infoCard}>
          <InfoRow label="Tên hiển thị" value="An Nguyễn" />
          <InfoRow label="Email" value="an@example.com" />
          <InfoRow label="Chuyến đi đã tham gia" value="1 chuyến" last />
        </Card>
      </View>
      <Button label="Cài đặt" onPress={onSettings} variant="secondary" />
      <Text style={styles.note}>Thông tin hồ sơ hiện là dữ liệu UI minh họa.</Text>
    </Page>
  );
}

function InfoRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.infoRow, !last && styles.infoRowBorder]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 25, fontWeight: '900' },
  profileCard: { alignItems: 'center', paddingVertical: 26 },
  avatar: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 38, height: 76, justifyContent: 'center', width: 76 },
  avatarText: { color: colors.primaryDark, fontSize: 29, fontWeight: '900' },
  name: { color: colors.ink, fontSize: 21, fontWeight: '900', marginTop: 13 },
  email: { color: colors.muted, fontSize: 13, marginTop: 5 },
  memberBadge: { backgroundColor: colors.primarySoft, borderRadius: 20, marginTop: 15, paddingHorizontal: 12, paddingVertical: 7 },
  badgeText: { color: colors.primaryDark, fontSize: 11, fontWeight: '800' },
  section: { gap: 12 },
  infoCard: { paddingBottom: 4, paddingTop: 4 },
  infoRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 52 },
  infoRowBorder: { borderBottomColor: colors.border, borderBottomWidth: 1 },
  infoLabel: { color: colors.muted, fontSize: 13 },
  infoValue: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 11, textAlign: 'center' },
});
