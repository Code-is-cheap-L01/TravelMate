import { SafeAreaView } from "react-native-safe-area-context";
import { AppModal, Button } from "../../../shared/pilot";
import { useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, spacing, radius, typography } from "../../../shared/theme";
import type { Trip, TripInvite, TripMember } from "../types";
import { buildInviteDeepLink } from "../itineraryValidation";
import QRCodeView from "../../expenses/vietqr/QRCodeView";

function confirmAction(title: string, message: string, actions: Parameters<typeof Alert.alert>[2]) {
  if (Platform.OS === 'web') {
    if (window.confirm(title + '\n' + message)) actions?.[1]?.onPress?.()
    return
  }
  Alert.alert(title, message, actions)
}

interface InviteMembersModalProps {
  visible: boolean;
  trip: Trip | null;
  members: TripMember[];
  currentUserId: string;
  isOwner: boolean;
  latestInvite: TripInvite | null;
  onClose: () => void;
  onCreateInvite: () => Promise<TripInvite>;
  onRevokeInvite: (inviteId: string) => Promise<void>;
  onRemoveMember: (member: TripMember) => Promise<void>;
  onTransferOwner: (newOwnerMemberId: string) => Promise<void>;
  onLeaveTrip: () => Promise<void>;
}

export function InviteMembersModal({
  visible,
  trip,
  members,
  currentUserId,
  isOwner,
  latestInvite,
  onClose,
  onCreateInvite,
  onRevokeInvite,
  onRemoveMember,
  onTransferOwner,
  onLeaveTrip,
}: InviteMembersModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!trip) return null;

  const deepLink = latestInvite
    ? buildInviteDeepLink(latestInvite.inviteCode)
    : "";

  const activeMembers = members.filter((m) => m.status === "active");
  const inactiveMembers = members.filter((m) => m.status !== "active");

  async function handleGenerateInvite() {
    setBusy(true);
    setError(null);
    try {
      await onCreateInvite();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tạo mã mời.");
    } finally {
      setBusy(false);
    }
  }

  async function handleShareInvite() {
    if (!latestInvite || !trip) return;
    try {
      await Share.share({
        title: `Mời tham gia ${trip.name}`,
        message: `Tham gia chuyến đi "${trip.name}" trên TravelMate!\n\nMở nhanh bằng Deep Link: ${deepLink}\nHoặc nhập mã mời: ${latestInvite.inviteCode}`,
      });
    } catch {
      // User dismissed share sheet
    }
  }

  function confirmRevoke() {
    if (!latestInvite) return;
    confirmAction(
      "Thu hồi mã mời?",
      "Mã mời này sẽ không thể sử dụng được nữa.",
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Thu hồi",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            setError(null);
            try {
              await onRevokeInvite(latestInvite.id);
            } catch (err) {
              setError(
                err instanceof Error ? err.message : "Không thể thu hồi mã.",
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  function confirmRemoveMember(member: TripMember) {
    confirmAction(
      `Loại ${member.displayName}?`,
      "Thành viên này sẽ mất quyền xem và sửa lịch trình chuyến đi.",
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Loại thành viên",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            setError(null);
            try {
              await onRemoveMember(member);
            } catch (err) {
              setError(
                err instanceof Error ? err.message : "Không thể loại thành viên.",
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  function confirmTransferOwner(member: TripMember) {
    confirmAction(
      "Chuyển quyền trưởng đoàn?",
      `Chuyển quyền quản trị chuyến đi cho ${member.displayName}? Bạn sẽ trở thành thành viên thường.`,
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Chuyển quyền",
          onPress: async () => {
            setBusy(true);
            setError(null);
            try {
              await onTransferOwner(member.id);
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : "Không thể chuyển quyền trưởng đoàn.",
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  function confirmLeaveTrip() {
    confirmAction(
      "Rời khỏi chuyến đi?",
      "Bạn sẽ không còn nhận cập nhật lịch trình của chuyến đi này.",
      [
        { text: "Ở lại", style: "cancel" },
        {
          text: "Rời chuyến",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            setError(null);
            try {
              await onLeaveTrip();
              onClose();
            } catch (err) {
              setError(
                err instanceof Error ? err.message : "Không thể rời chuyến đi.",
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  return (
    <AppModal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable accessible={false} style={styles.backdrop} onPress={onClose} />
        <SafeAreaView edges={["bottom", "left", "right"]} style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={styles.title}>Thành viên và lời mời</Text>
              <Text numberOfLines={2} style={styles.subtitle}>{trip.name}</Text>
            </View>
            <Button label="Đóng" variant="quiet" onPress={onClose} />
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {error ? (
              <View style={styles.errorBox}>
                <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* INVITE SECTION */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>Mời bạn đồng hành</Text>
              {isOwner ? (
                <>
                  <Text style={styles.sectionDesc}>
                    Mỗi mã mời dùng một lần và tự hết hạn sau 24 giờ. Bạn bè có
                    thể quét QR hoặc mở đường dẫn để tham gia.
                  </Text>

                  {latestInvite ? (
                    <View style={styles.inviteCard}>
                      <View style={styles.qrWrapper}>
                        <QRCodeView value={deepLink} targetSize={188} quietZone={3} />
                      </View>

                      <Text style={styles.inviteLabel}>Mã mời (chạm giữ để sao chép)</Text>
                      <Text selectable style={styles.inviteCode}>
                        {latestInvite.inviteCode}
                      </Text>

                      <Text style={styles.inviteLabel}>Đường dẫn tham gia</Text>
                      <Text selectable style={styles.deepLinkText}>
                        {deepLink}
                      </Text>

                      <Text style={styles.expiryText}>
                        Hết hạn:{" "}
                        {new Date(latestInvite.expiresAt).toLocaleString("vi-VN")}
                      </Text>

                      <View style={styles.inviteActions}>
                        <Button label="Chia sẻ lời mời" icon="share" onPress={() => void handleShareInvite()} />
                        <Button label="Thu hồi" variant="danger" disabled={busy} onPress={confirmRevoke} />
                        <Button label="Tạo mã mới cho người tiếp theo" variant="secondary"
                          disabled={busy} onPress={() => void handleGenerateInvite()} />
                      </View>
                    </View>
                  ) : (
                    <Button label="Tạo mã mời & QR ngay" icon="add" loading={busy}
                      style={{ marginTop: spacing.md }} onPress={() => void handleGenerateInvite()} />
                  )}
                </>
              ) : (
                <Text style={styles.sectionDesc}>
                  Chỉ trưởng đoàn mới có thể tạo hoặc thu hồi mã mời.
                </Text>
              )}
            </View>

            {/* MEMBERS LIST */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>
                Thành viên đang tham gia ({activeMembers.length})
              </Text>
              {activeMembers.map((member) => {
                const isMe = member.userId === currentUserId;
                return (
                  <View key={member.id} style={styles.memberRow}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {member.displayName.slice(0, 1).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.memberName}>
                        {member.displayName}
                        {isMe ? " (Bạn)" : ""}
                      </Text>
                      <Text style={styles.memberRole}>
                        {member.role === "owner" ? "Trưởng đoàn" : "Thành viên"}
                      </Text>
                    </View>

                    {isOwner && !isMe ? (
                      <View style={styles.memberBtns}>
                        <Button label="Trao quyền" variant="secondary" disabled={busy}
                          onPress={() => confirmTransferOwner(member)} />
                        <Button label="Loại" variant="danger" disabled={busy}
                          onPress={() => confirmRemoveMember(member)} />
                      </View>
                    ) : null}
                  </View>
                );
              })}

              {inactiveMembers.length > 0 ? (
                <View style={styles.inactiveSection}>
                  <Text style={styles.inactiveTitle}>
                    Đã rời chuyến ({inactiveMembers.length})
                  </Text>
                  {inactiveMembers.map((m) => (
                    <Text key={m.id} style={styles.inactiveName}>
                      • {m.displayName}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>

            {!isOwner ? (
              <Button label="Rời khỏi chuyến đi" variant="danger" disabled={busy} onPress={confirmLeaveTrip} />
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.scrim,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: "90%", width: "100%", alignSelf: "center", maxWidth: 600,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: 10,
  },
  handle: {
    alignSelf: "center",
    backgroundColor: colors.border,
    borderRadius: 3,
    height: 4,
    marginBottom: 14,
    width: 42,
  },
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  title: { color: colors.ink, ...typography.section },
  subtitle: { color: colors.muted, ...typography.caption, marginTop: 2 },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  errorText: { color: colors.danger, ...typography.badge },
  sectionBox: { marginBottom: spacing.lg, padding: spacing.xs },
  sectionTitle: { color: colors.ink, ...typography.subtitle },
  sectionDesc: {
    color: colors.muted,
    ...typography.caption,
    marginTop: spacing.xs,
  },
  inviteCard: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    marginTop: spacing.md,
    padding: 14,
  },
  qrWrapper: { marginBottom: 10 },
  inviteLabel: {
    color: colors.muted,
    ...typography.badge,
    marginTop: 6,
  },
  inviteCode: {
    color: colors.primaryDark,
    ...typography.section,
    letterSpacing: 0.5,
    marginTop: 2,
    textAlign: "center",
  },
  deepLinkText: {
    color: colors.primaryDark,
    ...typography.caption,
    marginTop: 2,
    textAlign: "center",
  },
  expiryText: { color: colors.muted, ...typography.caption, marginTop: spacing.sm },
  inviteActions: {
    gap: spacing.sm,
    marginTop: spacing.md,
    width: "100%",
  },
  memberRow: {
    alignItems: "center",
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: spacing.sm, flexWrap: "wrap",
    paddingVertical: spacing.md,
  },
  avatar: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  avatarText: { color: colors.primaryDark, ...typography.button },
  memberName: { color: colors.ink, ...typography.label },
  memberRole: { color: colors.muted, ...typography.caption, marginTop: 2 },
  memberBtns: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, width: "100%", justifyContent: "flex-end" },
  inactiveSection: { marginTop: 10 },
  inactiveTitle: { color: colors.muted, ...typography.badge },
  inactiveName: { color: colors.muted, ...typography.caption, marginTop: 3 },
});
