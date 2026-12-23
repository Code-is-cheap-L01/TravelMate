import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../../constants/theme";
import type { ItineraryStop } from "../../types/itinerary";
import { extractTimeHHmm } from "../../utils/itineraryValidation";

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
            <Pressable
              onPress={() => onEdit(stop)}
              style={styles.eventCard}
            >
              <Text style={styles.eventTitle}>{stop.name}</Text>
              <Text style={styles.eventSub}>
                {time}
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
              <Pressable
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
  container: { gap: 12 },
  slotRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
  },
  timeCol: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "700",
    paddingTop: 12,
    width: 48,
  },
  eventCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: 14,
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  freeCard: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderWidth: 1,
  },
  eventTitle: {
    color: colors.primaryDark,
    fontSize: 14.5,
    fontWeight: "800",
  },
  eventSub: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 3,
  },
  unscheduledWrap: { gap: 10, marginTop: 4 },
  unscheduledLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
  },
});
