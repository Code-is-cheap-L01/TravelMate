import { useAuthStore } from '../../store/authStore';
import { useStore } from 'zustand';
import { useAccount } from '../../store/AccountProvider';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, radius, typography } from '../../shared/theme';
import { Button, Card, Page } from '../../shared/Primitives';

function PendingWarning({ account }: { account: NonNullable<ReturnType<typeof useAccount>> }) {
  const count = useStore(account.engine.store, state => state.data?.outbox.length);
  if (count === 0) return null;
  return <Text accessibilityRole="alert" style={styles.warning}>
    {count == null ? 'Chưa kiểm tra được dữ liệu trên máy.' :
      `Còn ${count} thay đổi chưa đồng bộ. Hãy ở lại và kiểm tra mục Chuyến đi trước khi đăng xuất.`}
  </Text>;
}

export function LogoutScreen({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const account = useAccount();
  const guest = useAuthStore(s => s.session?.user.isGuest);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function logout() {
    setBusy(true);
    try {
      await onConfirm();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return (
    <Page>
      <View style={styles.container}>
        <Card style={styles.card}>
          <View style={styles.icon}><Text style={styles.iconText}>↪</Text></View>
          <Text style={styles.title}>Đăng xuất khỏi TravelMate?</Text>
          <Text style={styles.body}>
            {guest ? 'Bạn sẽ mất quyền truy cập phiên khách này. Hãy nâng cấp tài khoản trong Hồ sơ để giữ chuyến đi.' : 'Bạn có thể đăng nhập lại bằng email và mật khẩu.'}
            {' '}Khi mất mạng, ứng dụng chỉ đăng xuất trên thiết bị này.
          </Text>
          {account && <PendingWarning account={account} />}
          {failed && <Text accessibilityRole="alert" style={styles.warning}>Không xóa được phiên trên thiết bị. Vui lòng thử lại.</Text>}
          <Button style={{ alignSelf: 'stretch' }} disabled={busy} label="Ở lại ứng dụng" onPress={onCancel} variant="secondary" />
          <Button style={{ alignSelf: 'stretch' }} label="Đăng xuất" loading={busy} onPress={logout} variant="danger" />
        </Card>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', minHeight: 400 },
  card: { alignItems: 'center', gap: spacing.lg, padding: spacing.xxl },
  icon: { alignItems: 'center', backgroundColor: colors.dangerSoft, borderRadius: radius.pill, height: 56, justifyContent: 'center', width: 56 },
  warning: { ...typography.body, color: colors.danger, textAlign: 'center' },
  iconText: { color: colors.danger, fontSize: 26 },
  title: { color: colors.ink, ...typography.title, textAlign: 'center' },
  body: { color: colors.muted, ...typography.body, textAlign: 'center' },
});
