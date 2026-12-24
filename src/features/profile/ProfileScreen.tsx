import { useEffect, useState } from 'react'
import { Platform } from 'react-native'
import { BankForm, type Bank } from '../expenses/vietqr/BankForm'
import { loadBank, saveBank } from '../expenses/vietqr/bankStorage'
import { PageHeading } from '../../shared/Navigation';
import { useAuthStore } from '../../store/authStore';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, radius, typography } from '../../shared/theme';
import { Button, Card, Page } from '../../shared/Primitives';

export function ProfileScreen({ onAccount, onSettings, onUpgrade }: { onUpgrade: () => void; onAccount: () => void; onSettings: () => void }) {
  const user = useAuthStore(state => state.session?.user);
  const [bank, setBank] = useState<Bank>()
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (user) void loadBank(user.id).then(setBank).catch(() => setError('Không đọc được thông tin nhận tiền.'))
  }, [user?.id])
  const name = user?.displayName ?? 'Khách';
  return (
    <Page>
      <PageHeading eyebrow="TÀI KHOẢN" title="Hồ sơ cá nhân" />
      <Card style={styles.profileCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{name.charAt(0).toLocaleUpperCase('vi-VN')}</Text></View>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.email}>{user?.isGuest ? 'Tài khoản khách' : 'Thành viên'}</Text>
        <Text style={styles.note}>{user?.isGuest ? 'Đăng ký để giữ chuyến đi khi đổi thiết bị hoặc đăng xuất.' : 'Đăng nhập bằng email để mở lại các chuyến đi trên thiết bị khác.'}</Text>
      </Card>
      {user?.isGuest && <Button label="Nâng cấp tài khoản" onPress={onUpgrade} />}
      <Button label="Đổi tên hiển thị" onPress={onAccount} />
      {user && Platform.OS !== 'web' && <Card style={{ gap: spacing.md }}>
        <Text style={styles.email}>Nhận tiền qua VietQR</Text>
        <Text style={styles.note}>Chỉ lưu trên thiết bị này. Khi bạn là người nhận, thông tin sẽ được điền sẵn lúc tạo mã.</Text>
        {!!error && <Text accessibilityRole="alert">{error}</Text>}
        {editing && <BankForm initial={bank} submitLabel="Lưu tài khoản" submit={async value => {
          await saveBank(user.id, value)
          setBank(value)
          setEditing(false)
          setError('')
        }} />}
        <Button label={editing ? 'Hủy' : bank ? 'Sửa tài khoản nhận tiền' : 'Thêm tài khoản nhận tiền'}
          variant="secondary" onPress={() => setEditing(!editing)} />
        {bank && !editing && <Button label="Xóa thông tin ngân hàng" variant="quiet" onPress={async () => {
          try { await saveBank(user.id); setBank(undefined) }
          catch { setError('Không xóa được tài khoản nhận tiền.') }
        }} />}
      </Card>}
      <Button label="Cài đặt" onPress={onSettings} variant="secondary" />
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
