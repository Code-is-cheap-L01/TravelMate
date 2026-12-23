import React, { useEffect, useState, useMemo } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Alert,
} from "react-native";
import { colors, spacing, radius, typography, fonts } from "../../../shared/theme";
import { formatVnd } from "../utils/format";
import {
  VIETNAM_BANKS,
  buildVietQRPayload,
  findBankByBin,
} from "./vietqr";
import QRCodeView from "./QRCodeView";

export default function VietQRModal({
  visible,
  transfer,
  onClose,
  onUpdateRecipientBank,
}) {
  const [editing, setEditing] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const [bankBin, setBankBin] = useState("970436");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");

  useEffect(() => {
    if (!visible || !transfer) return;
    setEditing(false);
    setShowRaw(false);
    setBankBin(transfer.toBankBin || "970436");
    setAccountNumber(transfer.toAccountNumber || "");
    setAccountName(transfer.toAccountName || transfer.toName || "");
  }, [visible, transfer]);

  const bankObj = findBankByBin(bankBin);

  const qrResult = useMemo(() => {
    if (!transfer) return { payload: "", error: null };
    try {
      const payload = buildVietQRPayload({
        bankBin: bankBin,
        accountNumber: accountNumber,
        amountVnd: transfer.amountVnd,
        description: transfer.description,
      });
      return { payload, error: null };
    } catch (err) {
      return { payload: "", error: err.message };
    }
  }, [transfer, bankBin, accountNumber]);

  async function handleSaveBank() {
    if (!/^\d{6}$/.test(bankBin) || accountNumber.trim().length < 4) {
      Alert.alert(
        "Thiếu thông tin",
        "Vui lòng chọn ngân hàng và nhập số tài khoản hợp lệ.",
      );
      return;
    }
    const chosen = findBankByBin(bankBin);
    await onUpdateRecipientBank(transfer.toMemberId, {
      bankBin,
      bankShortName: chosen ? chosen.shortName : "BANK",
      accountNumber: accountNumber.trim(),
      accountName:
        accountName.trim().toUpperCase() || transfer.toName.toUpperCase(),
    });
    setEditing(false);
  }

  if (!transfer) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.card}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.topRow}>
              <Text style={styles.title}>Mã VietQR động</Text>
              <View style={styles.offlineBadge}>
                <Text style={styles.offlineBadgeText}>Offline-ready</Text>
              </View>
            </View>

            <Text style={styles.subtitle}>
              {transfer.fromName} chuyển cho{" "}
              <Text style={{ fontFamily: fonts.bold, color: colors.ink }}>
                {transfer.toName}
              </Text>
            </Text>

            <Text style={styles.amountText}>
              {formatVnd(transfer.amountVnd)}
            </Text>

            <View style={styles.qrContainer}>
              {qrResult.error ? (
                <Text style={styles.errorText}>{qrResult.error}</Text>
              ) : (
                <QRCodeView
                  value={qrResult.payload}
                  targetSize={216}
                  quietZone={3}
                />
              )}
            </View>

            <View style={styles.infoBox}>
              <InfoRow
                label="Ngân hàng"
                value={
                  bankObj ? `${bankObj.name} (${bankObj.shortName})` : bankBin
                }
              />
              <InfoRow
                label="Số tài khoản"
                value={accountNumber || "Chưa nhập"}
              />
              <InfoRow
                label="Chủ tài khoản"
                value={accountName || transfer.toName}
              />
              <InfoRow label="Nội dung CK" value={transfer.description} />
            </View>

            <Text style={styles.note}>
              Mã sinh theo chuẩn EMVCo / NAPAS 247 ngay trên máy (không cần
              mạng). Số tài khoản mặc định là dữ liệu minh họa — bấm "Sửa STK"
              để nhập STK thật và quét thử.
            </Text>

            <View style={styles.helperBtns}>
              <TouchableOpacity
                style={styles.smallBtn}
                onPress={() => setEditing((v) => !v)}
              >
                <Text style={styles.smallBtnText}>
                  {editing ? "Hủy sửa" : "Sửa STK"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.smallBtn}
                onPress={() => setShowRaw((v) => !v)}
              >
                <Text style={styles.smallBtnText}>
                  {showRaw ? "Ẩn chuỗi EMVCo" : "Xem chuỗi EMVCo"}
                </Text>
              </TouchableOpacity>
            </View>

            {showRaw && qrResult.payload ? (
              <View style={styles.rawBox}>
                <Text style={styles.rawText} selectable>
                  {qrResult.payload}
                </Text>
              </View>
            ) : null}

            {editing ? (
              <View style={styles.editBox}>
                <Text style={styles.editLabel}>Chọn ngân hàng</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginBottom: spacing.sm }}
                >
                  <View style={{ flexDirection: "row", gap: spacing.sm }}>
                    {VIETNAM_BANKS.slice(0, 10).map((b) => (
                      <TouchableOpacity
                        key={b.bin}
                        style={[
                          styles.bankChip,
                          bankBin === b.bin && styles.bankChipActive,
                        ]}
                        onPress={() => setBankBin(b.bin)}
                      >
                        <Text
                          style={[
                            styles.bankChipText,
                            bankBin === b.bin && { color: colors.onPrimary },
                          ]}
                        >
                          {b.shortName}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>

                <Text style={styles.editLabel}>Số tài khoản</Text>
                <TextInput
                  style={styles.input}
                  value={accountNumber}
                  onChangeText={setAccountNumber}
                  placeholder="Nhập STK..."
                  keyboardType="numeric"
                />
                <Text style={styles.editLabel}>
                  Tên chủ tài khoản (không dấu)
                </Text>
                <TextInput
                  style={styles.input}
                  value={accountName}
                  onChangeText={setAccountName}
                  placeholder="NGUYEN VAN A"
                  autoCapitalize="characters"
                />
                <TouchableOpacity
                  style={styles.saveBankBtn}
                  onPress={handleSaveBank}
                >
                  <Text style={styles.saveBankText}>Lưu STK vào SQLite</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>Đóng</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function InfoRow({ label, value }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.lg,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.scrim,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    maxHeight: "90%",
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    ...typography.section,
    color: colors.ink,
  },
  offlineBadge: {
    backgroundColor: colors.secondarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  offlineBadgeText: {
    color: colors.secondary,
    ...typography.badge,
    },
  subtitle: {
    color: colors.muted,
    ...typography.body,
    marginTop: spacing.xs,
  },
  amountText: {
    ...typography.headline,
    color: colors.primary,
    textAlign: "center",
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  qrContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: spacing.sm,
  },
  infoBox: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  infoLabel: {
    color: colors.muted,
    ...typography.caption,
  },
  infoValue: {
    color: colors.ink,
    ...typography.badge,
    flexShrink: 1,
    textAlign: "right",
  },
  note: {
    ...typography.caption,
    color: colors.subtle,
    textAlign: "center",
    marginTop: spacing.sm,
    },
  helperBtns: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  smallBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    alignItems: "center",
  },
  smallBtnText: {
    color: colors.primary,
    ...typography.badge,
    },
  rawBox: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.inverse,
  },
  rawText: {
    color: colors.code,
    fontSize: 10.5,
    fontFamily: "monospace",
  },
  editBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  editLabel: {
    ...typography.badge,
    color: colors.ink,
    marginBottom: spacing.xs,
    marginTop: spacing.sm,
  },
  bankChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bankChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  bankChipText: {
    ...typography.badge,
    color: colors.ink,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    ...typography.body,
  },
  saveBankBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.secondary,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: "center",
  },
  saveBankText: {
    color: colors.onPrimary,
    ...typography.label,
  },
  closeBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
  },
  closeBtnText: {
    color: colors.onPrimary,
    ...typography.button,
  },
  errorText: {
    color: colors.danger,
    ...typography.body,
  },
});
