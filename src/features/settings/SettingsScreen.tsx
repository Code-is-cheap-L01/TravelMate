import { useAccount } from '../../store/AccountProvider'
import { useAuthStore } from '../../store/authStore';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useState, useEffect } from 'react';
import { monitoringState, subscribeMonitoring, setMonitoringConsent } from '../../monitoring/firebase';
import { track, reportFailure } from '../../monitoring/metrics';
import { colors, spacing, typography } from '../../shared/theme';
import { Button, Card, Icon, Page } from '../../shared/pilot';

type SettingsAction = 'onboarding' | 'survey' | 'auth' | 'logout';

export function SettingsScreen({
  onNavigate,
}: {
  onNavigate: (screen: SettingsAction) => void;
}) {
  const user = useAuthStore(state => state.session?.user);
  const { alerts, warning, toggleReminder } = useAccount()!.reminders
  const [error, setError] = useState('')
  const [monitoring, setMonitoring] = useState(monitoringState)
  const [monitoringBusy, setMonitoringBusy] = useState(false)
  useEffect(() => subscribeMonitoring(() => setMonitoring(monitoringState())), [])

  return (
    <Page>
      <Text style={styles.groupTitle} accessibilityRole="header">Thông báo và quyền riêng tư</Text>
      <Card style={styles.settingsCard}>
        <SettingRow label="Thông báo chuyến đi" detail={Platform.OS === 'web' ? 'Dùng bản cài trên điện thoại để nhận nhắc lịch' : 'Nhắc trước 10 phút cho chuyến đang chọn'}>
          <Switch accessibilityLabel="Thông báo chuyến đi"
            disabled={Platform.OS === 'web'}
            onValueChange={async () => {
              setError('')
              try { await toggleReminder('alerts') }
              catch { setError('Không bật được nhắc lịch. Kiểm tra quyền thông báo.') }
            }}
            thumbColor={colors.surface}
            trackColor={{ false: colors.border, true: colors.primary }}
            value={alerts}
          />
        </SettingRow>
        <SettingRow label="Chia sẻ số liệu sử dụng và lỗi" detail={monitoring.available
          ? 'Tự nguyện gửi thời gian thao tác, kết quả đồng bộ và lỗi tới Google Firebase để cải thiện ứng dụng. Không gửi tên, số tiền, ngân hàng hoặc vị trí. Có thể tắt bất cứ lúc nào.'
          : 'Chưa khả dụng trên bản ứng dụng này'}>
          <Switch accessibilityLabel="Chia sẻ số liệu sử dụng và lỗi" value={monitoring.enabled} disabled={!monitoring.available || monitoringBusy}
            onValueChange={async value => {
              setMonitoringBusy(true)
              setError('')
              try { await setMonitoringConsent(value) }
              catch { setError('Không cập nhật được lựa chọn chia sẻ số liệu. Hãy thử lại.') }
              finally { setMonitoringBusy(false) }
            }} />
        </SettingRow>
      </Card>
      <Text style={styles.groupTitle} accessibilityRole="header">Tùy chọn ứng dụng</Text>
      <Card style={styles.settingsCard}>
        <SettingRow label="Ngôn ngữ" detail="Tiếng Việt" />
        <SettingRow label="Khảo sát sở thích" detail="Thay đổi sở thích đã lưu trên máy" onPress={() => onNavigate('survey')}>
          <Icon name="forward" color={colors.primaryDark} />
        </SettingRow>
        <SettingRow label="Xem giới thiệu" detail="Tìm hiểu các tính năng TravelMate" onPress={() => onNavigate('onboarding')}>
          <Icon name="forward" color={colors.primaryDark} />
        </SettingRow>
      </Card>

      {monitoring.enabled && <Button label="Gửi sự kiện kiểm tra monitoring" variant="secondary" onPress={() => {
        track('monitoring_probe')
        reportFailure('MONITORING_PROBE')
        setError('Đã yêu cầu gửi sự kiện kiểm tra. Kết quả xuất hiện trên Firebase khi có mạng.')
      }} />}

      {!!(error || warning) && <Text accessibilityRole="alert">{error || warning}</Text>}
      <Text style={styles.groupTitle} accessibilityRole="header">Tài khoản</Text>
      <Card style={styles.settingsCard}>
        <SettingRow label={user ? 'Đổi tên hiển thị' : 'Tạo tài khoản khách'}
          detail={user?.displayName ?? 'Chỉ cần một tên hiển thị'} onPress={() => onNavigate('auth')}>
          <Icon name="forward" color={colors.primaryDark} />
        </SettingRow>
      </Card>

      {user && <Button label="Đăng xuất" icon="logout" onPress={() => onNavigate('logout')} variant="danger" />}
      <Text style={styles.version}>TravelMate · Bản thử nghiệm</Text>
    </Page>
  );
}

function SettingRow({
  label,
  detail,
  onPress,
  children,
}: {
  label: string;
  detail: string;
  onPress?: () => void;
  children?: React.ReactNode;
}) {
  const content = (
    <>
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{label}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
      {children}
    </>
  );

  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.primarySoft }]}>
        {content}
      </Pressable>
    );
  }

  return <View style={styles.row}>{content}</View>;
}

const styles = StyleSheet.create({
  settingsCard: { gap: 0, paddingBottom: spacing.xxs, paddingTop: spacing.xxs },
  row: { alignItems: 'center', borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: spacing.md, justifyContent: 'space-between', minHeight: 68, paddingVertical: spacing.md },
  rowCopy: { flex: 1, gap: spacing.xs },
  rowTitle: { color: colors.ink, ...typography.label },
  rowDetail: { color: colors.muted, ...typography.caption },
  groupTitle: { color: colors.ink, ...typography.section, marginBottom: -spacing.md },
  version: { color: colors.muted, ...typography.caption, textAlign: 'center' },
});
