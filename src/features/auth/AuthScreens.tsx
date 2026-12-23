import { useRef, useState } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import { sessions } from '../../api'
import { ApiError } from '../../api/client'
import { useAuthStore } from '../../store/authStore'
import { colors, spacing, typography } from '../../shared/theme'
import { Button, Page, TextField } from '../../shared/Primitives'

export function AuthScreen({ onDone }: { onDone: () => void }) {
  const user = useAuthStore(state => state.session?.user)
  const submitting = useRef(false)
  const [name, setName] = useState(user?.displayName ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    if (submitting.current || !name.trim()) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      if (user) await sessions.rename(name)
      else await sessions.createGuest(name)
      onDone()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không thể lưu phiên khách. Vui lòng thử lại.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  return (
    <Page>
      <View style={styles.form}>
        <Text style={styles.title}>{user ? 'Tên hiển thị' : 'Bạn tên gì?'}</Text>
        <Text style={styles.body}>Các thành viên trong chuyến đi sẽ thấy tên này.</Text>
        <TextField label="Tên của bạn" placeholder="Ví dụ: Minh Anh" value={name}
          onChangeText={setName} editable={!busy} maxLength={40} autoCapitalize="words" />
        {!user && <Text style={styles.body}>
          {Platform.OS === 'web'
            ? 'Bản web chỉ giữ phiên trong tab này. Tải lại hoặc đóng trang sẽ mất quyền truy cập tài khoản khách.'
            : 'Phiên khách được lưu trên thiết bị này. Sau khi đăng xuất hoặc xóa dữ liệu ứng dụng, bạn không thể khôi phục tài khoản khách.'}
        </Text>}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Button loading={busy} label={user ? 'Lưu thay đổi' : 'Tạo phiên khách'}
          disabled={!name.trim() || name.trim() === user?.displayName} onPress={submit} />
      </View>
    </Page>
  )
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  title: { color: colors.ink, ...typography.title },
  body: { color: colors.muted, ...typography.body },
  error: { color: colors.danger, ...typography.body },
})
