import { statusLabel } from "../TripSummary";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing, radius, typography } from "../../../shared/theme";
import type { ItineraryStop } from "../types";
import { extractTimeHHmm } from "../itineraryValidation";

interface ItineraryHourlyViewProps {
  stops: ItineraryStop[];
  timeZone: string;
  onEdit: (stop: ItineraryStop) => void;
}

export function ItineraryHourlyView({
  stops,
  timeZone,
  onEdit,
}: ItineraryHourlyViewProps) {
  const scheduled = [...stops]
    .filter((s) => Boolean(extractTimeHHmm(s.scheduledAt, timeZone)))
    .sort((a, b) =>
      extractTimeHHmm(a.scheduledAt, timeZone).localeCompare(
        extractTimeHHmm(b.scheduledAt, timeZone),
      ),
    );
  const unscheduled = stops.filter(
    (s) => !extractTimeHHmm(s.scheduledAt, timeZone),
  );

  return (
    <View style={styles.container}>
      {scheduled.map((stop) => {
        const time = extractTimeHHmm(stop.scheduledAt, timeZone);
        return (
          <View key={stop.id} style={styles.slotRow}>
            <Text style={styles.timeCol}>{time}</Text>
            <Pressable accessibilityRole="button"
              onPress={() => onEdit(stop)}
              style={styles.eventCard}
            >
              <Text style={styles.eventTitle}>{stop.name}</Text>
              <Text style={styles.eventSub}>
                {statusLabel[stop.status]}
                {stop.note ? ` · ${stop.note}` : ""}
              </Text>
            </Pressable>
          </View>
        );
      })}

      {unscheduled.length > 0 ? (
        <View style={styles.unscheduledWrap}>
          <Text style={styles.unscheduledLabel}>
            Chưa đặt giờ ({unscheduled.length})
          </Text>
          {unscheduled.map((stop) => (
            <View key={stop.id} style={styles.slotRow}>
              <Text style={styles.timeCol}>--:--</Text>
              <Pressable accessibilityRole="button"
                onPress={() => onEdit(stop)}
                style={[styles.eventCard, styles.freeCard]}
              >
                <Text style={styles.eventTitle}>{stop.name}</Text>
                <Text style={styles.eventSub}>
                  {stop.note || "Chạm để đặt giờ dự kiến"}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  slotRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.md,
  },
  timeCol: {
    color: colors.muted,
    ...typography.label,
    paddingTop: spacing.md,
    minWidth: 48, fontVariant: ["tabular-nums"],
  },
  eventCard: {
    backgroundColor: colors.surface,
    borderLeftWidth: 4, borderLeftColor: colors.secondary, minHeight: 48,
    borderRadius: radius.md,
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: spacing.md,
  },
  freeCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
  },
  eventTitle: {
    color: colors.ink,
    ...typography.subtitle,
  },
  eventSub: {
    color: colors.muted,
    ...typography.body,
    marginTop: 3,
  },
  unscheduledWrap: { gap: 10, marginTop: spacing.xs },
  unscheduledLabel: {
    color: colors.muted,
    ...typography.badge,
  },
});
