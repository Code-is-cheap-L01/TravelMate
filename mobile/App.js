import { useState } from 'react';
import {
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  Linking,
} from 'react-native';

const members = [
  { name: 'Minh', color: '#DDEBFF' },
  { name: 'An', color: '#FFE7D6' },
  { name: 'Linh', color: '#E8E2FF' },
  { name: 'Bạn', color: '#D9F3E8' },
];

export default function App() {
  const [checkedIn, setCheckedIn] = useState(false);

  const openMaps = async () => {
    const url =
      'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent('Hồ Xuân Hương, Đà Lạt');

    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Không thể mở bản đồ', 'Vui lòng thử lại sau.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#F5F7FB" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>THỨ BẢY, 21 THÁNG 11</Text>
            <Text style={styles.greeting}>Chào Minh 👋</Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>M</Text>
          </View>
        </View>

        <View style={styles.tripCard}>
          <View style={styles.tripCardTop}>
            <View style={styles.tripBadge}>
              <View style={styles.statusDot} />
              <Text style={styles.tripBadgeText}>ĐANG DIỄN RA</Text>
            </View>
            <Text style={styles.tripDays}>Ngày 2 / 4</Text>
          </View>
          <Text style={styles.tripTitle}>Đà Lạt mùa hoa</Text>
          <Text style={styles.tripSubtitle}>20 – 23 tháng 11, 2026</Text>
          <View style={styles.tripDivider} />
          <View style={styles.tripFooter}>
            <View style={styles.memberStack}>
              {members.map((member, index) => (
                <View
                  key={member.name}
                  style={[
                    styles.memberAvatar,
                    { backgroundColor: member.color, marginLeft: index ? -9 : 0 },
                  ]}
                >
                  <Text style={styles.memberInitial}>
                    {member.name === 'Bạn' ? 'B' : member.name[0]}
                  </Text>
                </View>
              ))}
            </View>
            <Text style={styles.memberCount}>4 thành viên</Text>
            <Text style={styles.tripArrow}>›</Text>
          </View>
          <View style={styles.decorCircle} />
          <View style={styles.decorCircleSmall} />
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Hành trình hôm nay</Text>
          <Text style={styles.dayLabel}>THỨ BẢY</Text>
        </View>

        <View style={styles.stopRow}>
          <View style={styles.timeline}>
            <Text style={styles.stopTime}>09:30</Text>
            <View style={styles.timelineLine}>
              <View style={styles.timelineDot} />
            </View>
          </View>
          <View style={styles.stopCard}>
            <View style={styles.stopTypeIcon}>
              <Text style={styles.stopEmoji}>☕</Text>
            </View>
            <View style={styles.stopInfo}>
              <Text style={styles.stopType}>ĐIỂM TIẾP THEO</Text>
              <Text style={styles.stopName}>Cà phê Túi Mơ To</Text>
              <Text style={styles.stopAddress}>Hẻm 31 Sào Nam · 1,2 km</Text>
            </View>
            <Text style={styles.stopArrow}>›</Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          <Pressable
            accessibilityRole="button"
            onPress={openMaps}
            style={({ pressed }) => [
              styles.mapButton,
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={styles.mapButtonText}>↗  Mở bản đồ</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setCheckedIn((value) => !value)}
            style={({ pressed }) => [
              styles.checkInButton,
              checkedIn && styles.checkedInButton,
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={styles.checkInButtonText}>
              {checkedIn ? '✓  Đã đến' : 'Đã đến'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.expenseCard}>
          <View style={styles.expenseIcon}>
            <Text style={styles.expenseEmoji}>₫</Text>
          </View>
          <View style={styles.expenseInfo}>
            <Text style={styles.expenseTitle}>Quỹ chuyến đi</Text>
            <Text style={styles.expenseCaption}>Chi tiêu được ghi nhận cùng nhóm</Text>
          </View>
          <Text style={styles.expenseTotal}>1,25tr</Text>
        </View>

        <View style={styles.demoNote}>
          <View style={styles.demoDot} />
          <Text style={styles.demoNoteText}>
            Giao diện mẫu · Sẵn sàng chạy trên Expo Go
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FB',
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 30,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  eyebrow: {
    color: '#8791A3',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  greeting: {
    color: '#19243A',
    fontSize: 23,
    fontWeight: '800',
    marginTop: 5,
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#DCE9FF',
  },
  avatarText: {
    color: '#246BFD',
    fontSize: 16,
    fontWeight: '800',
  },
  tripCard: {
    overflow: 'hidden',
    backgroundColor: '#246BFD',
    borderRadius: 22,
    padding: 20,
    marginBottom: 27,
  },
  tripCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tripBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#7CF0BC',
    marginRight: 6,
  },
  tripBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  tripDays: {
    color: '#D9E5FF',
    fontSize: 12,
    fontWeight: '600',
  },
  tripTitle: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '800',
    marginTop: 18,
  },
  tripSubtitle: {
    color: '#D9E5FF',
    fontSize: 13,
    marginTop: 5,
  },
  tripDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginTop: 19,
    marginBottom: 14,
  },
  tripFooter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  memberStack: {
    flexDirection: 'row',
    marginRight: 9,
  },
  memberAvatar: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 27,
    height: 27,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#246BFD',
  },
  memberInitial: {
    color: '#24344D',
    fontSize: 9,
    fontWeight: '800',
  },
  memberCount: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  tripArrow: {
    color: '#FFFFFF',
    fontSize: 26,
    lineHeight: 26,
    marginLeft: 'auto',
  },
  decorCircle: {
    position: 'absolute',
    right: -40,
    top: -50,
    width: 135,
    height: 135,
    borderRadius: 68,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  decorCircleSmall: {
    position: 'absolute',
    right: 41,
    top: -68,
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  sectionTitle: {
    color: '#19243A',
    fontSize: 17,
    fontWeight: '800',
  },
  dayLabel: {
    color: '#8791A3',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  stopRow: {
    flexDirection: 'row',
  },
  timeline: {
    width: 58,
    alignItems: 'flex-start',
  },
  stopTime: {
    color: '#738097',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 7,
  },
  timelineLine: {
    position: 'absolute',
    top: 28,
    right: 0,
    bottom: -7,
    width: 1,
    backgroundColor: '#DCE3EF',
    alignItems: 'center',
  },
  timelineDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#246BFD',
    borderWidth: 2,
    borderColor: '#F5F7FB',
    marginTop: 0,
  },
  stopCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    padding: 13,
    minHeight: 86,
    shadowColor: '#253858',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  stopTypeIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#FFF2E5',
    marginRight: 11,
  },
  stopEmoji: {
    fontSize: 19,
  },
  stopInfo: {
    flex: 1,
  },
  stopType: {
    color: '#246BFD',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  stopName: {
    color: '#19243A',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 4,
  },
  stopAddress: {
    color: '#8791A3',
    fontSize: 10,
    marginTop: 4,
  },
  stopArrow: {
    color: '#9AA4B5',
    fontSize: 24,
    marginLeft: 5,
  },
  actionRow: {
    flexDirection: 'row',
    marginTop: 13,
    marginLeft: 58,
    gap: 9,
  },
  mapButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: 13,
    backgroundColor: '#E5EDFF',
  },
  mapButtonText: {
    color: '#246BFD',
    fontSize: 12,
    fontWeight: '800',
  },
  checkInButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: 13,
    backgroundColor: '#246BFD',
  },
  checkedInButton: {
    backgroundColor: '#16845D',
  },
  checkInButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  buttonPressed: {
    opacity: 0.78,
  },
  expenseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    padding: 15,
    marginTop: 25,
    shadowColor: '#253858',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  expenseIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#E2F7EE',
    marginRight: 12,
  },
  expenseEmoji: {
    color: '#16845D',
    fontSize: 17,
    fontWeight: '800',
  },
  expenseInfo: {
    flex: 1,
  },
  expenseTitle: {
    color: '#19243A',
    fontSize: 13,
    fontWeight: '800',
  },
  expenseCaption: {
    color: '#8791A3',
    fontSize: 10,
    marginTop: 4,
  },
  expenseTotal: {
    color: '#19243A',
    fontSize: 15,
    fontWeight: '800',
  },
  demoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 21,
  },
  demoDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#21B67A',
    marginRight: 7,
  },
  demoNoteText: {
    color: '#8B95A6',
    fontSize: 10,
    fontWeight: '600',
  },
});
