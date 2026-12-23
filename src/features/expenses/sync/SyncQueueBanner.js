import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { colors, spacing, radius, typography } from "../../../shared/theme";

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
    ? colors.warningSoft
    : conflictCount > 0
      ? colors.dangerSoft
      : pendingCount > 0
        ? colors.primarySoft
        : colors.successSoft;

  const fg = !isEffectivelyOnline
    ? colors.warning
    : conflictCount > 0
      ? colors.danger
      : pendingCount > 0
        ? colors.primary
        : colors.success;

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
              { color: simulateOffline ? colors.onPrimary : colors.ink },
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
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    ...typography.badge,
    flexShrink: 1,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  chipBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  chipNeutral: {
    backgroundColor: colors.translucentSurface,
  },
  chipOfflineOn: {
    backgroundColor: colors.warning,
  },
  chipText: {
    ...typography.badge,
    },
  syncBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  syncBtnText: {
    color: colors.onPrimary,
    ...typography.badge,
    },
});
