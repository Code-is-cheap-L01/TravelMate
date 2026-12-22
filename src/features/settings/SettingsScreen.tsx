import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useState } from 'react';
import { colors } from '../../shared/theme';
import { Button, Card, Page } from '../../shared/Primitives';

type SettingsAction = 'onboarding' | 'survey' | 'login' | 'signup' | 'logout';

export function SettingsScreen({
  onNavigate,
}: {
  onNavigate: (screen: SettingsAction) => void;
}) {
  const [notifications, setNotifications] = useState(true);

  return (
    <Page>
      <Text style={styles.title}>Cài đặt</Text>
      <Card style={styles.settingsCard}>
        <SettingRow label="Thông báo chuyến đi" detail="Nhắc lịch trình và cập nhật nhóm">
          <Switch
            onValueChange={setNotifications}
            thumbColor="#FFFFFF"
            trackColor={{ false: colors.border, true: colors.primary }}
            value={notifications}
          />
        </SettingRow>
        <SettingRow label="Ngôn ngữ" detail="Tiếng Việt">
          <Text style={styles.chevron}>›</Text>
        </SettingRow>
        <SettingRow label="Khảo sát sở thích" detail="Tùy chỉnh gợi ý chuyến đi" onPress={() => onNavigate('survey')}>
          <Text style={styles.chevron}>›</Text>
        </SettingRow>
        <SettingRow label="Xem giới thiệu" detail="Tìm hiểu các tính năng TravelMate" onPress={() => onNavigate('onboarding')}>
          <Text style={styles.chevron}>›</Text>
        </SettingRow>
      </Card>

      <Text style={styles.groupTitle}>TÀI KHOẢN</Text>
      <Card style={styles.settingsCard}>
        <SettingRow label="Đăng nhập" detail="Giao diện minh họa" onPress={() => onNavigate('login')}>
          <Text style={styles.chevron}>›</Text>
        </SettingRow>
        <SettingRow label="Tạo tài khoản" detail="Giao diện minh họa" onPress={() => onNavigate('signup')}>
          <Text style={styles.chevron}>›</Text>
        </SettingRow>
      </Card>

      <Button label="Đăng xuất" onPress={() => onNavigate('logout')} variant="danger" />
      <Text style={styles.version}>TravelMate · Bản thử nghiệm kết nối backend</Text>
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
  children: React.ReactNode;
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
      <Pressable onPress={onPress} style={styles.row}>
        {content}
      </Pressable>
    );
  }

  return <View style={styles.row}>{content}</View>;
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 25, fontWeight: '900' },
  settingsCard: { paddingBottom: 2, paddingTop: 2 },
  row: { alignItems: 'center', borderBottomColor: colors.border, borderBottomWidth: 1, flexDirection: 'row', gap: 12, justifyContent: 'space-between', minHeight: 67 },
  rowCopy: { flex: 1, gap: 4 },
  rowTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  rowDetail: { color: colors.muted, fontSize: 11 },
  chevron: { color: colors.muted, fontSize: 25, paddingHorizontal: 5 },
  groupTitle: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: -12 },
  version: { color: colors.muted, fontSize: 11, textAlign: 'center' },
});
