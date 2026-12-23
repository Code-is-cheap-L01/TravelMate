import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  ScrollView,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, spacing, radius, typography } from "../../../shared/theme";
import {
  formatFullDate,
  getTodayDateOnly,
  getTripTotalDays,
  isValidDateOnly,
} from "../itineraryValidation";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

interface DateRangePickerModalProps {
  visible: boolean;
  initialStartDate: string;
  initialEndDate: string;
  onClose: () => void;
  onConfirm: (startDate: string, endDate: string) => void;
}

function toDateOnly(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

export function DateRangePickerModal({
  visible,
  initialStartDate,
  initialEndDate,
  onClose,
  onConfirm,
}: DateRangePickerModalProps) {
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date().getMonth());

  useEffect(() => {
    if (!visible) return;
    const safeStart = isValidDateOnly(initialStartDate)
      ? initialStartDate
      : getTodayDateOnly();
    const safeEnd =
      isValidDateOnly(initialEndDate) && initialEndDate >= safeStart
        ? initialEndDate
        : safeStart;
    setStartDate(safeStart);
    setEndDate(safeEnd);

    const [y, m] = safeStart.split("-").map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
  }, [visible, initialStartDate, initialEndDate]);

  const calendarCells = useMemo(() => {
    const firstDayUtc = new Date(Date.UTC(viewYear, viewMonth, 1));
    // Monday = 0, ..., Sunday = 6
    const startOffset = (firstDayUtc.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

    const cells: Array<{ key: string; day: number | null; dateOnly: string | null }> = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push({ key: `empty-pre-${i}`, day: null, dateOnly: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateOnly = toDateOnly(viewYear, viewMonth, d);
      cells.push({ key: dateOnly, day: d, dateOnly });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ key: `empty-post-${cells.length}`, day: null, dateOnly: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  }

  function handleSelectDay(dateOnly: string) {
    if (!startDate || (startDate && endDate && startDate !== endDate)) {
      setStartDate(dateOnly);
      setEndDate(dateOnly);
      return;
    }

    if (dateOnly < startDate) {
      setStartDate(dateOnly);
      setEndDate(startDate);
    } else {
      setEndDate(dateOnly);
    }
  }

  const effectiveEnd = endDate || startDate;
  const totalDays =
    startDate && effectiveEnd ? getTripTotalDays(startDate, effectiveEnd) : 0;
  const nights = Math.max(0, totalDays - 1);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.backBtn}>
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Chọn ngày</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.heading}>Ngày đi – Ngày về</Text>
          <Text style={styles.rangeText}>
            {startDate ? formatFullDate(startDate) : "Chọn ngày đi"} →{" "}
            {effectiveEnd ? formatFullDate(effectiveEnd) : "Chọn ngày về"}
          </Text>

          <View style={styles.monthBar}>
            <Pressable
              onPress={() => shiftMonth(-1)}
              style={styles.monthNavBtn}
            >
              <Text style={styles.monthNavText}>‹</Text>
            </Pressable>
            <Text style={styles.monthLabel}>
              Tháng {viewMonth + 1}, {viewYear}
            </Text>
            <Pressable
              onPress={() => shiftMonth(1)}
              style={styles.monthNavBtn}
            >
              <Text style={styles.monthNavText}>›</Text>
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((w) => (
              <Text key={w} style={styles.weekText}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {calendarCells.map((cell) => {
              if (!cell.day || !cell.dateOnly) {
                return <View key={cell.key} style={styles.dayCell} />;
              }
              const isStart = cell.dateOnly === startDate;
              const isEnd = cell.dateOnly === effectiveEnd;
              const inRange =
                Boolean(startDate && effectiveEnd) &&
                cell.dateOnly >= startDate &&
                cell.dateOnly <= effectiveEnd;

              return (
                <Pressable
                  key={cell.key}
                  onPress={() => handleSelectDay(cell.dateOnly!)}
                  style={[
                    styles.dayCell,
                    inRange && styles.dayCellInRange,
                    (isStart || isEnd) && styles.dayCellEdge,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      inRange && styles.dayTextInRange,
                      (isStart || isEnd) && styles.dayTextEdge,
                    ]}
                  >
                    {cell.day}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {totalDays > 0 ? (
            <Text style={styles.summaryText}>
              {totalDays} ngày{nights > 0 ? `, ${nights} đêm` : ""}
            </Text>
          ) : null}

          <Pressable
            onPress={() => {
              if (startDate && effectiveEnd) {
                onConfirm(startDate, effectiveEnd);
                onClose();
              }
            }}
            style={styles.confirmBtn}
          >
            <Text style={styles.confirmText}>Xác nhận ngày</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.surface, flex: 1 },
  header: {
    alignItems: "center",
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: spacing.md,
  },
  backBtn: {
    alignItems: "center",
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  backIcon: { color: colors.primary, ...typography.headline, marginTop: -2 },
  headerTitle: { color: colors.ink, ...typography.section },
  headerSpacer: { width: 36 },
  content: { flexGrow: 1, padding: spacing.xl },
  heading: { color: colors.ink, ...typography.title },
  rangeText: {
    color: colors.primary,
    ...typography.button,
    marginTop: spacing.sm,
  },
  monthBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
    marginTop: 22,
  },
  monthNavBtn: {
    alignItems: "center",
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  monthNavText: { color: colors.primary, ...typography.title },
  monthLabel: { color: colors.ink, ...typography.subtitle },
  weekRow: {
    flexDirection: "row",
    marginBottom: spacing.sm,
  },
  weekText: {
    color: colors.muted,
    flex: 1,
    ...typography.badge,
    textAlign: "center",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCell: {
    alignItems: "center",
    borderRadius: radius.md,
    height: 44,
    justifyContent: "center",
    marginVertical: 2,
    width: "14.2857%",
  },
  dayCellInRange: {
    backgroundColor: colors.primarySoft,
  },
  dayCellEdge: {
    backgroundColor: colors.primary,
  },
  dayText: {
    color: colors.ink,
    ...typography.label,
  },
  dayTextInRange: {
    color: colors.primaryDark,
    fontFamily: typography.badge.fontFamily,
  },
  dayTextEdge: {
    color: colors.onPrimary,
    fontFamily: typography.badge.fontFamily,
  },
  summaryText: {
    color: colors.muted,
    ...typography.label,
    marginTop: 18,
  },
  confirmBtn: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    justifyContent: "center",
    marginTop: 18,
    minHeight: 52,
  },
  confirmText: { color: colors.onPrimary, ...typography.button },
});
