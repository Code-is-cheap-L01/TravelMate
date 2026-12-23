import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors } from "../../constants/theme";
import type { Trip, TripInvite, TripMember } from "../../types/itinerary";
import { buildInviteDeepLink } from "../../utils/itineraryValidation";
// @ts-ignore - Component QR thuần JS dùng chung từ Task 5
import QRCodeView from "../QRCodeView";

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
    Alert.alert(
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
    Alert.alert(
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
    Alert.alert(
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
    Alert.alert(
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
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Thành viên & Lời mời</Text>
              <Text style={styles.subtitle}>{trip.name}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closePill}>
              <Text style={styles.closePillText}>Đóng</Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* INVITE SECTION */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>Mời bạn bè (QR & Deep Link)</Text>
              {isOwner ? (
                <>
                  <Text style={styles.sectionDesc}>
                    Mỗi mã mời dùng một lần và tự hết hạn sau 24 giờ. Bạn bè có
                    thể quét QR hoặc mở Deep Link để vào ngay lịch trình.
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

                      <Text style={styles.inviteLabel}>Deep Link</Text>
                      <Text selectable style={styles.deepLinkText}>
                        {deepLink}
                      </Text>

                      <Text style={styles.expiryText}>
                        Hết hạn:{" "}
                        {new Date(latestInvite.expiresAt).toLocaleString("vi-VN")}
                      </Text>

                      <View style={styles.inviteActions}>
                        <Pressable
                          onPress={() => void handleShareInvite()}
                          style={styles.shareBtn}
                        >
                          <Text style={styles.shareBtnText}>Chia sẻ lời mời</Text>
                        </Pressable>
                        <Pressable
                          onPress={confirmRevoke}
                          disabled={busy}
                          style={styles.revokeBtn}
                        >
                          <Text style={styles.revokeBtnText}>Thu hồi</Text>
                        </Pressable>
                      </View>

                      <Pressable
                        onPress={() => void handleGenerateInvite()}
                        disabled={busy}
                        style={styles.newCodeBtn}
                      >
                        <Text style={styles.newCodeBtnText}>
                          + Tạo mã mới cho người tiếp theo
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => void handleGenerateInvite()}
                      disabled={busy}
                      style={styles.primaryBtn}
                    >
                      {busy ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text style={styles.primaryBtnText}>
                          Tạo mã mời & QR ngay
                        </Text>
                      )}
                    </Pressable>
                  )}
                </>
              ) : (
                <Text style={styles.sectionDesc}>
                  Chỉ trưởng đoàn (Owner) mới có quyền tạo hoặc thu hồi mã mời
                  thành viên mới.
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
                        <Pressable
                          onPress={() => confirmTransferOwner(member)}
                          disabled={busy}
                          style={styles.miniBtn}
                        >
                          <Text style={styles.miniBtnText}>Trao quyền</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => confirmRemoveMember(member)}
                          disabled={busy}
                          style={[styles.miniBtn, styles.miniDangerBtn]}
                        >
                          <Text style={styles.miniDangerText}>Loại</Text>
                        </Pressable>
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
              <Pressable
                onPress={confirmLeaveTrip}
                disabled={busy}
                style={styles.leaveBtn}
              >
                <Text style={styles.leaveBtnText}>Rời khỏi chuyến đi</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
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
    backgroundColor: "rgba(15, 23, 42, 0.5)",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "90%",
    paddingBottom: Platform.OS === "ios" ? 30 : 20,
    paddingHorizontal: 20,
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
    marginBottom: 12,
  },
  title: { color: colors.ink, fontSize: 20, fontWeight: "900" },
  subtitle: { color: colors.muted, fontSize: 12.5, marginTop: 2 },
  closePill: {
    backgroundColor: colors.background,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  closePillText: { color: colors.ink, fontSize: 12.5, fontWeight: "700" },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    marginBottom: 12,
    padding: 12,
  },
  errorText: { color: colors.danger, fontSize: 12.5, fontWeight: "700" },
  sectionBox: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
    padding: 14,
  },
  sectionTitle: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  sectionDesc: {
    color: colors.muted,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  primaryBtn: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 12,
    marginTop: 12,
    minHeight: 46,
    justifyContent: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  inviteCard: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 12,
    padding: 14,
  },
  qrWrapper: { marginBottom: 10 },
  inviteLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 6,
  },
  inviteCode: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: 0.5,
    marginTop: 2,
    textAlign: "center",
  },
  deepLinkText: {
    color: colors.primaryDark,
    fontSize: 11.5,
    marginTop: 2,
    textAlign: "center",
  },
  expiryText: { color: colors.muted, fontSize: 11, marginTop: 8 },
  inviteActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    width: "100%",
  },
  shareBtn: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 11,
    flex: 1,
    justifyContent: "center",
    minHeight: 42,
  },
  shareBtnText: { color: "#FFFFFF", fontSize: 13.5, fontWeight: "800" },
  revokeBtn: {
    alignItems: "center",
    backgroundColor: colors.dangerSoft,
    borderRadius: 11,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 14,
  },
  revokeBtnText: { color: colors.danger, fontSize: 13, fontWeight: "800" },
  newCodeBtn: { marginTop: 10, paddingVertical: 6 },
  newCodeBtnText: { color: colors.primary, fontSize: 12.5, fontWeight: "800" },
  memberRow: {
    alignItems: "center",
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: 10,
    paddingVertical: 10,
  },
  avatar: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  avatarText: { color: colors.primaryDark, fontSize: 15, fontWeight: "900" },
  memberName: { color: colors.ink, fontSize: 14, fontWeight: "700" },
  memberRole: { color: colors.muted, fontSize: 11.5, marginTop: 2 },
  memberBtns: { flexDirection: "row", gap: 6 },
  miniBtn: {
    backgroundColor: colors.primarySoft,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  miniBtnText: { color: colors.primaryDark, fontSize: 11, fontWeight: "800" },
  miniDangerBtn: { backgroundColor: colors.dangerSoft },
  miniDangerText: { color: colors.danger, fontSize: 11, fontWeight: "800" },
  inactiveSection: { marginTop: 10 },
  inactiveTitle: { color: colors.muted, fontSize: 11.5, fontWeight: "700" },
  inactiveName: { color: colors.muted, fontSize: 12, marginTop: 3 },
  leaveBtn: {
    alignItems: "center",
    backgroundColor: colors.dangerSoft,
    borderRadius: 13,
    justifyContent: "center",
    marginBottom: 8,
    minHeight: 46,
  },
  leaveBtnText: { color: colors.danger, fontSize: 14, fontWeight: "800" },
});
