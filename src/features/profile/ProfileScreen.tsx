import { useEffect, useState } from 'react'
import { Platform } from 'react-native'
import { BankForm, type Bank } from '../expenses/vietqr/BankForm'
import { loadBank, saveBank } from '../expenses/vietqr/bankStorage'
import { useAuthStore } from '../../store/authStore';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, radius, typography } from '../../shared/theme';
import { Button, Card, Icon, Page, StatusMessage, StatusTag } from '../../shared/pilot';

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
      <Text accessibilityRole="header" style={styles.name}>Hồ sơ cá nhân</Text>
      <Card>
        <View style={styles.identity}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{Array.from(name)[0]?.toLocaleUpperCase('vi-VN')}</Text></View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={styles.userName}>{name}</Text>
            <StatusTag tone={user?.isGuest ? 'info' : 'success'} label={user?.isGuest ? 'Tài khoản khách' : 'Thành viên'} />
          </View>
        </View>
        <Text style={styles.note}>{user?.isGuest ? 'Đăng ký để giữ chuyến đi khi đổi thiết bị hoặc đăng xuất.' : 'Đăng nhập bằng email để mở lại các chuyến đi trên thiết bị khác.'}</Text>
        {user?.isGuest && <Button label="Nâng cấp tài khoản" onPress={onUpgrade} />}
        <Button label="Đổi tên hiển thị" variant={user?.isGuest ? 'quiet' : 'secondary'} icon="edit" onPress={onAccount} />
      </Card>
      {user && Platform.OS !== 'web' && <Card style={{ gap: spacing.md }}>
        <View style={styles.identity}>
          <Icon name="bank" color={colors.primary} />
          <Text style={styles.userName}>Nhận tiền qua VietQR</Text>
        </View>
        <Text style={styles.note}>Chỉ lưu trên thiết bị này. Khi bạn là người nhận, thông tin sẽ được điền sẵn lúc tạo mã.</Text>
        {!!error && <StatusMessage tone="error" message={error} />}
        {editing && <BankForm initial={bank} submitLabel="Lưu tài khoản" submit={async value => {
          await saveBank(user.id, value)
          setBank(value)
          setEditing(false)
          setError('')
        }} />}
        <Button label={editing ? 'Hủy' : bank ? 'Sửa tài khoản nhận tiền' : 'Thêm tài khoản nhận tiền'}
          variant="secondary" onPress={() => setEditing(!editing)} />
        {bank && !editing && <Button label="Xóa thông tin ngân hàng" variant="danger" onPress={async () => {
          try { await saveBank(user.id); setBank(undefined) }
          catch { setError('Không xóa được tài khoản nhận tiền.') }
        }} />}
      </Card>}
      <Button label="Cài đặt" icon="settings" onPress={onSettings} variant="outline" />
    </Page>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: radius.pill, minHeight: 64, justifyContent: 'center', minWidth: 64 },
  avatarText: { color: colors.primaryDark, ...typography.headline },
  name: { color: colors.ink, ...typography.title },
  userName: { color: colors.ink, ...typography.section, flexShrink: 1 },
  note: { color: colors.muted, ...typography.body },
});
