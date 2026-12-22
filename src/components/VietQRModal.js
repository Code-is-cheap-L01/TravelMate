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
import { COLORS, RADIUS, SPACING } from "../constants/theme";
import { formatVnd } from "../utils/format";
import {
  VIETNAM_BANKS,
  buildVietQRPayload,
  findBankByBin,
} from "../utils/vietqr";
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
              <Text style={{ fontWeight: "800", color: COLORS.ink }}>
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
                  style={{ marginBottom: 8 }}
                >
                  <View style={{ flexDirection: "row", gap: 6 }}>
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
                            bankBin === b.bin && { color: "#FFFFFF" },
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
    padding: SPACING.lg,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  card: {
    width: "100%",
    maxWidth: 380,
    maxHeight: "90%",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.ink,
  },
  offlineBadge: {
    backgroundColor: COLORS.secondaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  offlineBadgeText: {
    color: COLORS.secondary,
    fontSize: 11.5,
    fontWeight: "700",
  },
  subtitle: {
    color: COLORS.inkMuted,
    fontSize: 14,
    marginTop: 4,
  },
  amountText: {
    fontSize: 28,
    fontWeight: "800",
    color: COLORS.primary,
    textAlign: "center",
    marginTop: 10,
    marginBottom: 10,
  },
  qrContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 6,
  },
  infoBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: SPACING.md,
    gap: 6,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  infoLabel: {
    color: COLORS.inkMuted,
    fontSize: 12.5,
  },
  infoValue: {
    color: COLORS.ink,
    fontSize: 12.5,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "right",
  },
  note: {
    fontSize: 11.5,
    color: COLORS.inkSubtle,
    textAlign: "center",
    marginTop: 10,
    lineHeight: 16,
  },
  helperBtns: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  smallBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    alignItems: "center",
  },
  smallBtnText: {
    color: COLORS.primary,
    fontSize: 12.5,
    fontWeight: "700",
  },
  rawBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: RADIUS.sm,
    backgroundColor: "#111827",
  },
  rawText: {
    color: "#A7F3D0",
    fontSize: 10.5,
    fontFamily: "monospace",
  },
  editBox: {
    marginTop: 12,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
  },
  editLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.ink,
    marginBottom: 4,
    marginTop: 6,
  },
  bankChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bankChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  bankChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.ink,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  saveBankBtn: {
    marginTop: 10,
    backgroundColor: COLORS.secondary,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: "center",
  },
  saveBankText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13.5,
  },
  closeBtn: {
    marginTop: 14,
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: "center",
  },
  closeBtnText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 14.5,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
  },
});
