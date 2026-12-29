import { useRef, useState, type ComponentRef } from 'react'
import { TravelBanner } from '../../shared/TravelBanner'
import { Platform, StyleSheet, Text, type TextInput, View } from 'react-native'
import { sessions } from '../../api'
import { ApiError } from '../../api/client'
import { useAuthStore } from '../../store/authStore'
import { colors, spacing, typography } from '../../shared/theme'
import { Button, Card, Page, StatusMessage, TextField } from '../../shared/pilot'

type Input = ComponentRef<typeof TextInput>
type Field = 'name' | 'email' | 'password' | 'confirm'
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
  const [error, setError] = useState<{ field?: Field; message: string }>()
  const fields = {
    name: useRef<Input>(null), email: useRef<Input>(null),
    password: useRef<Input>(null), confirm: useRef<Input>(null),
  }
  function fieldProps(field: Field, update: (value: string) => void, next?: Field) {
    return {
      ref: fields[field],
      error: error?.field === field ? error.message : undefined,
      returnKeyType: next ? 'next' as const : 'done' as const,
      submitBehavior: next ? 'submit' as const : 'blurAndSubmit' as const,
      onSubmitEditing: next ? () => fields[next].current?.focus() : submit,
      onChangeText(value: string) {
        update(value)
        if (!error?.field || error.field === field || (error.field === 'confirm' && field === 'password')) setError(undefined)
      },
    }
  }
  function invalid(field: Field, message: string) {
    setError({ field, message })
    fields[field].current?.focus()
  }
  const submitting = useRef(false)
  const usesEmail = mode !== 'guest' && mode !== 'rename'
  const signup = mode === 'register' || mode === 'upgrade'
  function switchMode(next: Mode) {
    setMode(next)
    setError(undefined)
    setPassword('')
    setConfirm('')
  }
  async function submit() {
    if (submitting.current) return
    if (mode !== 'login' && !name.trim()) return invalid('name', 'Nhập tên hiển thị.')
    if (usesEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return invalid('email', 'Email không hợp lệ.')
    if (usesEmail && (password.length < 8 || !password.trim())) return invalid('password', 'Mật khẩu cần ít nhất 8 ký tự.')
    if (signup && password !== confirm) return invalid('confirm', 'Mật khẩu xác nhận không khớp.')
    submitting.current = true
    setBusy(true)
    setError(undefined)
    try {
      if (mode === 'rename') await sessions.rename(name)
      else if (mode === 'guest') await sessions.createGuest(name)
      else await sessions.account(mode, email, password, mode === 'login' ? undefined : name)
      onDone()
    } catch (e) {
      setError({ message: e instanceof ApiError ? e.message : 'Không lưu được phiên. Vui lòng thử lại.' })
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  return <Page>
    {!user && <TravelBanner compact />}
    <Card style={styles.form}>
      <Text accessibilityRole="header" style={styles.title}>{titles[mode]}</Text>
      {mode === 'upgrade' && <Text style={styles.body}>Chuyến đi, quyền thành viên và chi phí hiện tại được giữ nguyên.</Text>}
      {mode !== 'login' && <TextField label="Tên của bạn" placeholder="Ví dụ: Minh Anh" value={name}
        {...fieldProps('name', setName, usesEmail ? 'email' : undefined)} editable={!busy} maxLength={40} autoCapitalize="words" />}
      {usesEmail && <>
        <TextField label="Email" placeholder="ban@example.com" autoCapitalize="none" autoCorrect={false}
          keyboardType="email-address" autoComplete="email" editable={!busy} maxLength={254} value={email}
          {...fieldProps('email', setEmail, 'password')} />
        <TextField label="Mật khẩu" placeholder="Ít nhất 8 ký tự" secureTextEntry autoCapitalize="none"
          autoComplete={signup ? 'new-password' : 'current-password'} editable={!busy} maxLength={128} value={password}
          {...fieldProps('password', setPassword, signup ? 'confirm' : undefined)} />
        {signup && <TextField label="Xác nhận mật khẩu" secureTextEntry autoComplete="new-password" editable={!busy}
          autoCapitalize="none" maxLength={128} value={confirm} {...fieldProps('confirm', setConfirm)} />}
      </>}
      {mode === 'guest' && <Text style={styles.body}>{Platform.OS === 'web' ? 'Phiên khách sẽ mất khi tải lại hoặc đóng trang.' :
        'Phiên khách chỉ lưu trên máy này.'} Bạn có thể đăng ký trong Hồ sơ để giữ chuyến đi.</Text>}
      {error && !error.field && <StatusMessage tone="error" message={error.message} />}
      <Button loading={busy} label={actions[mode]} disabled={mode === 'rename' && name.trim() === user?.displayName} onPress={submit} />
    </Card>
    {!user && <View style={{ gap: spacing.sm }}>
      {mode !== 'login' && <Button disabled={busy} variant="secondary" label="Đăng nhập" onPress={() => switchMode('login')} />}
      {mode !== 'register' && <Button disabled={busy} variant="secondary" label="Đăng ký" onPress={() => switchMode('register')} />}
      {mode !== 'guest' && <Button disabled={busy} variant="quiet" label="Tiếp tục với tư cách khách" onPress={() => switchMode('guest')} />}
    </View>}
  </Page>
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  title: { color: colors.ink, ...typography.title },
  body: { color: colors.muted, ...typography.body },
})
