import { useRef, useState } from 'react'
import { TravelBanner } from '../../shared/TravelBanner'
import { Platform, StyleSheet, Text } from 'react-native'
import { sessions } from '../../api'
import { ApiError } from '../../api/client'
import { useAuthStore } from '../../store/authStore'
import { colors, spacing, typography } from '../../shared/theme'
import { Button, Card, Page, TextField } from '../../shared/Primitives'

type Mode = 'register' | 'login' | 'guest' | 'upgrade' | 'rename'
const titles = { register: 'Tạo tài khoản', login: 'Chào mừng trở lại', guest: 'Tiếp tục với tư cách khách',
  upgrade: 'Giữ lại chuyến đi của bạn', rename: 'Đổi tên hiển thị' }
const actions = { register: 'Đăng ký', login: 'Đăng nhập', guest: 'Tạo phiên khách',
  upgrade: 'Nâng cấp tài khoản', rename: 'Lưu thay đổi' }

export function AuthScreen({ initial, onDone }: { initial?: Mode; onDone: () => void }) {
  const user = useAuthStore(state => state.session?.user)
  const [mode, setMode] = useState<Mode>(user && initial !== 'upgrade' ? 'rename' : initial ?? 'login')
  const [name, setName] = useState(user?.displayName ?? '')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const usesEmail = mode !== 'guest' && mode !== 'rename'
  const signup = mode === 'register' || mode === 'upgrade'
  function switchMode(next: Mode) {
    setMode(next)
    setError('')
    setPassword('')
    setConfirm('')
  }
  async function submit() {
    if (submitting.current) return
    if (mode !== 'login' && !name.trim()) return setError('Nhập tên hiển thị.')
    if (usesEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Email không hợp lệ.')
    if (usesEmail && (password.length < 8 || !password.trim())) return setError('Mật khẩu cần ít nhất 8 ký tự.')
    if (signup && password !== confirm) return setError('Mật khẩu xác nhận không khớp.')
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      if (mode === 'rename') await sessions.rename(name)
      else if (mode === 'guest') await sessions.createGuest(name)
      else await sessions.account(mode, email, password, mode === 'login' ? undefined : name)
      onDone()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không lưu được phiên. Vui lòng thử lại.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  return <Page>
    {!user && <TravelBanner compact />}
    <Card style={styles.form}>
      <Text style={styles.title}>{titles[mode]}</Text>
      {mode === 'upgrade' && <Text style={styles.body}>Chuyến đi, quyền thành viên và chi phí hiện tại được giữ nguyên.</Text>}
      {mode !== 'login' && <TextField label="Tên của bạn" placeholder="Ví dụ: Minh Anh" value={name}
        onChangeText={setName} editable={!busy} maxLength={40} autoCapitalize="words" />}
      {usesEmail && <>
        <TextField label="Email" placeholder="ban@example.com" autoCapitalize="none" autoCorrect={false}
          keyboardType="email-address" autoComplete="email" editable={!busy} maxLength={254} value={email} onChangeText={setEmail} />
        <TextField label="Mật khẩu" placeholder="Ít nhất 8 ký tự" secureTextEntry autoCapitalize="none"
          autoComplete={signup ? 'new-password' : 'current-password'} editable={!busy} maxLength={128} value={password}
          onChangeText={setPassword} onSubmitEditing={signup ? undefined : submit} />
        {signup && <TextField label="Xác nhận mật khẩu" secureTextEntry autoComplete="new-password" editable={!busy}
          autoCapitalize="none" maxLength={128} value={confirm} onChangeText={setConfirm} onSubmitEditing={submit} />}
      </>}
      {mode === 'guest' && <Text style={styles.body}>{Platform.OS === 'web' ? 'Phiên khách sẽ mất khi tải lại hoặc đóng trang.' :
        'Phiên khách chỉ lưu trên máy này.'} Bạn có thể đăng ký trong Hồ sơ để giữ chuyến đi.</Text>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Button loading={busy} label={actions[mode]} disabled={mode === 'rename' && name.trim() === user?.displayName} onPress={submit} />
    </Card>
    {!user && <>
      {mode !== 'login' && <Button disabled={busy} variant="secondary" label="Đăng nhập" onPress={() => switchMode('login')} />}
      {mode !== 'register' && <Button disabled={busy} variant="secondary" label="Đăng ký" onPress={() => switchMode('register')} />}
      {mode !== 'guest' && <Button disabled={busy} variant="quiet" label="Tiếp tục với tư cách khách" onPress={() => switchMode('guest')} />}
    </>}
  </Page>
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  title: { color: colors.ink, ...typography.title },
  body: { color: colors.muted, ...typography.body },
  error: { backgroundColor: colors.dangerSoft, padding: spacing.md, color: colors.danger, ...typography.body },
})
