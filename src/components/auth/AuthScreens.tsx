import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../constants/theme';
import { Button, Page, TextField } from '../shared/Primitives';

type AuthMode = 'login' | 'signup' | 'confirmation';

export function AuthScreen({
  mode,
  onBack,
  onChangeMode,
}: {
  mode: AuthMode;
  onBack: () => void;
  onChangeMode: (next: AuthMode) => void;
}) {
  const isConfirmation = mode === 'confirmation';
  const isSignup = mode === 'signup';

  return (
    <Page>
      <Text style={styles.back} onPress={onBack}>‹  Quay lại</Text>
      <View style={styles.heading}>
        <View style={styles.mark}><Text style={styles.markText}>T</Text></View>
        <Text style={styles.title}>
          {isConfirmation ? 'Kiểm tra email' : isSignup ? 'Tạo tài khoản' : 'Chào mừng trở lại'}
        </Text>
        <Text style={styles.subtitle}>
          {isConfirmation
            ? 'Nhập mã xác nhận đã gửi đến email của bạn.'
            : isSignup
              ? 'Bắt đầu lên kế hoạch cho chuyến đi tiếp theo.'
              : 'Đăng nhập để tiếp tục hành trình cùng nhóm.'}
        </Text>
      </View>

      <View style={styles.form}>
        {isSignup ? <TextField label="Tên của bạn" placeholder="Ví dụ: Minh Anh" /> : null}
        {isConfirmation ? (
          <TextField
            autoCapitalize="characters"
            label="Mã xác nhận"
            maxLength={6}
            placeholder="Nhập mã 6 ký tự"
          />
        ) : (
          <TextField
            autoCapitalize="none"
            keyboardType="email-address"
            label="Email"
            placeholder="you@example.com"
          />
        )}
        {!isConfirmation ? (
          <TextField label="Mật khẩu" placeholder="Ít nhất 8 ký tự" secureTextEntry />
        ) : null}
        <Button
          label={isConfirmation ? 'Xác nhận email' : isSignup ? 'Tạo tài khoản' : 'Đăng nhập'}
          onPress={() => onChangeMode(isConfirmation ? 'login' : 'confirmation')}
        />
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          {isSignup ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}
        </Text>
        <Text
          onPress={() => onChangeMode(isSignup ? 'login' : 'signup')}
          style={styles.link}
        >
          {isSignup ? 'Đăng nhập' : 'Đăng ký'}
        </Text>
      </View>
      <Text style={styles.note}>Giao diện minh họa · xác thực sẽ được tích hợp ở phase sau</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  back: { color: colors.primary, fontSize: 15, fontWeight: '700', paddingVertical: 8 },
  heading: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  mark: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 22,
    height: 56,
    justifyContent: 'center',
    width: 56,
  },
  markText: { color: '#FFFFFF', fontSize: 28, fontWeight: '900' },
  title: { color: colors.ink, fontSize: 27, fontWeight: '900', textAlign: 'center' },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  form: { gap: 16 },
  footer: { alignItems: 'center', flexDirection: 'row', gap: 5, justifyContent: 'center' },
  footerText: { color: colors.muted, fontSize: 13 },
  link: { color: colors.primary, fontSize: 13, fontWeight: '800', padding: 5 },
  note: { color: colors.muted, fontSize: 11, textAlign: 'center' },
});
