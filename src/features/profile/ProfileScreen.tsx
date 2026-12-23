import { PageHeading } from '../../shared/Navigation';
import { useAuthStore } from '../../store/authStore';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, radius, typography } from '../../shared/theme';
import { Button, Card, Page } from '../../shared/Primitives';

export function ProfileScreen({ onAccount, onSettings }: { onAccount: () => void; onSettings: () => void }) {
  const user = useAuthStore(state => state.session?.user);
  const expired = useAuthStore(state => state.expired);
  const name = user?.displayName ?? 'Khách';
  return (
    <Page>
      <PageHeading eyebrow="TÀI KHOẢN" title="Hồ sơ cá nhân" />
      <Card style={styles.profileCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{name.charAt(0).toLocaleUpperCase('vi-VN')}</Text></View>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.email}>{user ? (user.isGuest ? 'Tài khoản khách' : 'Thành viên') : 'Đang xem bản mẫu'}</Text>
        <Text style={styles.note}>{user ? 'Dữ liệu chuyến đi gắn với tài khoản này. Bạn sẽ mất quyền truy cập nếu đăng xuất.' : 'Tạo tài khoản khách để lên lịch trình và lưu chi phí cho chuyến riêng.'}</Text>
      </Card>
      {expired && <Text accessibilityRole="alert" style={styles.note}>Phiên khách đã hết hạn. Hãy tạo phiên mới để tiếp tục.</Text>}
      <Button label={user ? 'Đổi tên hiển thị' : 'Tạo tài khoản khách'} onPress={onAccount} />
      <Button label="Cài đặt" onPress={onSettings} variant="secondary" />
      {!user && <Text style={styles.note}>Bạn vẫn có thể xem lịch trình mẫu mà không cần tài khoản.</Text>}
    </Page>
  );
}

const styles = StyleSheet.create({
  profileCard: { alignItems: 'center', paddingVertical: spacing.xxl },
  avatar: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: radius.pill, height: 76, justifyContent: 'center', width: 76 },
  avatarText: { color: colors.primaryDark, ...typography.headline },
  name: { color: colors.ink, ...typography.title, marginTop: spacing.md },
  email: { color: colors.muted, ...typography.body, marginTop: spacing.xs },
  note: { marginTop: spacing.md, color: colors.muted, ...typography.caption, textAlign: 'center' },
});
