import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { COLORS, RADIUS, SPACING } from "../../../shared/theme";

export default function SyncQueueBanner({
  isEffectivelyOnline,
  mockSync,
  simulateOffline,
  pendingCount,
  conflictCount,
  isSyncing,
  onToggleOffline,
  onSyncNow,
}) {
  const bg = !isEffectivelyOnline
    ? COLORS.warningLight
    : conflictCount > 0
      ? COLORS.dangerLight
      : pendingCount > 0
        ? COLORS.primaryLight
        : COLORS.successLight;

  const fg = !isEffectivelyOnline
    ? COLORS.warning
    : conflictCount > 0
      ? COLORS.danger
      : pendingCount > 0
        ? COLORS.primary
        : COLORS.success;

  const statusText = !isEffectivelyOnline
    ? `Chế độ Offline • ${pendingCount} mục chờ gửi`
    : conflictCount > 0
      ? `Có ${conflictCount} xung đột cần xử lý`
      : pendingCount > 0
        ? `Đang có ${pendingCount} mục chờ đồng bộ`
        : mockSync ? "Đã lưu trên thiết bị" : "Tất cả dữ liệu đã đồng bộ ✓";

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <View style={styles.left}>
        <View style={[styles.dot, { backgroundColor: fg }]} />
        <Text style={[styles.statusText, { color: fg }]} numberOfLines={1}>
          {isSyncing ? "Đang đồng bộ nền..." : statusText}
        </Text>
      </View>

      <View style={styles.actions}>
        {onToggleOffline && <TouchableOpacity
          style={[
            styles.chipBtn,
            simulateOffline ? styles.chipOfflineOn : styles.chipNeutral,
          ]}
          onPress={onToggleOffline}
          activeOpacity={0.75}
        >
          <Text
            style={[
              styles.chipText,
              { color: simulateOffline ? "#FFFFFF" : COLORS.ink },
            ]}
          >
            {simulateOffline ? "Bật mạng" : "Tắt 4G thử"}
          </Text>
        </TouchableOpacity>}

        {isEffectivelyOnline && pendingCount > 0 && (
          <TouchableOpacity
            style={styles.syncBtn}
            onPress={onSyncNow}
            disabled={isSyncing}
            activeOpacity={0.75}
          >
            <Text style={styles.syncBtnText}>Đồng bộ</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.sm,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12.5,
    fontWeight: "700",
    flexShrink: 1,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  chipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  chipNeutral: {
    backgroundColor: "rgba(255,255,255,0.85)",
  },
  chipOfflineOn: {
    backgroundColor: COLORS.warning,
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  syncBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  syncBtnText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
});
