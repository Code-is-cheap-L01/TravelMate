import { Icon, IconButton, useReducedMotion } from "../../../shared/pilot";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, spacing, radius, typography } from "../../../shared/theme";
import type { ItineraryStop, StopStatus } from "../types";
import {
  extractTimeHHmm,
  moveStopInList,
} from "../itineraryValidation";

const ROW_GAP = 14;

const STATUS_META: Record<
  StopStatus,
  { label: string; bg: string; fg: string }
> = {
  planned: { label: "Sắp tới", bg: colors.primarySoft, fg: colors.primaryDark },
  in_progress: { label: "Đang đi", bg: colors.warningSoft, fg: colors.warning },
  completed: { label: "Đã xong", bg: colors.successSoft, fg: colors.success },
  skipped: { label: "Bỏ qua", bg: colors.border, fg: colors.muted },
};

const STATUS_CYCLE: StopStatus[] = [
  "planned",
  "in_progress",
  "completed",
  "skipped",
];

interface DraggableStopListProps {
  stops: ItineraryStop[];
  timeZone: string;
  reorderMode: boolean;
  disabled?: boolean;
  onEdit: (stop: ItineraryStop) => void;
  onCharge: (stop: ItineraryStop) => void;
  onRequestDelete: (stop: ItineraryStop) => void;
  onChangeStatus: (stop: ItineraryStop, nextStatus: StopStatus) => Promise<void>;
  onReorder: (orderedStops: ItineraryStop[]) => Promise<void>;
  onDragActiveChange: (active: boolean) => void;
}

interface StopRowProps {
  stop: ItineraryStop;
  index: number;
  total: number;
  timeZone: string;
  reorderMode: boolean;
  isDragging: boolean;
  shiftOffset: number;
  dragTranslateY: Animated.Value;
  disabled?: boolean;
  onMeasureHeight: (index: number, height: number) => void;
  onDragStart: (index: number) => void;
  onDragMove: (dy: number) => void;
  onDragEnd: () => void;
  onMove: (from: number, to: number) => void;
  onEdit: (stop: ItineraryStop) => void;
  onCharge: (stop: ItineraryStop) => void;
  onRequestDelete: (stop: ItineraryStop) => void;
  onCycleStatus: (stop: ItineraryStop) => void;
}

function TimelineStopRow({
  stop,
  index,
  total,
  timeZone,
  reorderMode,
  isDragging,
  shiftOffset,
  dragTranslateY,
  disabled,
  onMeasureHeight,
  onDragStart,
  onDragMove,
  onDragEnd,
  onMove,
  onEdit,
  onCharge,
  onRequestDelete,
  onCycleStatus,
}: StopRowProps) {
  const indexRef = useRef(index);
  indexRef.current = index;

  const reducedMotion = useReducedMotion();
  const shiftAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion) {
      shiftAnim.setValue(shiftOffset);
      return;
    }
    const transition = Animated.timing(shiftAnim, {
      toValue: shiftOffset,
      duration: 150,
      useNativeDriver: true,
    });
    transition.start();
    return () => transition.stop();
  }, [shiftAnim, shiftOffset, reducedMotion]);

  const callbacksRef = useRef({
    onDragStart,
    onDragMove,
    onDragEnd,
    disabled,
    total,
    reorderMode,
  });
  callbacksRef.current = {
    onDragStart,
    onDragMove,
    onDragEnd,
    disabled,
    total,
    reorderMode,
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () =>
        !callbacksRef.current.disabled &&
        callbacksRef.current.reorderMode &&
        callbacksRef.current.total > 1,
      onMoveShouldSetPanResponder: (_, gesture) =>
        !callbacksRef.current.disabled &&
        callbacksRef.current.reorderMode &&
        callbacksRef.current.total > 1 &&
        Math.abs(gesture.dy) > 2,
      onPanResponderGrant: () => {
        callbacksRef.current.onDragStart(indexRef.current);
      },
      onPanResponderMove: (_, gesture) => {
        callbacksRef.current.onDragMove(gesture.dy);
      },
      onPanResponderRelease: () => {
        callbacksRef.current.onDragEnd();
      },
      onPanResponderTerminate: () => {
        callbacksRef.current.onDragEnd();
      },
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  const meta = STATUS_META[stop.status] ?? STATUS_META.planned;
  const timeLabel = extractTimeHHmm(stop.scheduledAt, timeZone);

  return (
    <Animated.View
      onLayout={(e) => onMeasureHeight(index, e.nativeEvent.layout.height)}
      style={[
        styles.rowContainer,
        !reorderMode && styles.stopCard,
        reorderMode && styles.rowReorderCard,
        isDragging
          ? [
              styles.rowDragging,
              { transform: [{ translateY: dragTranslateY }, { scale: reducedMotion ? 1 : 1.03 }] },
            ]
          : { transform: [{ translateY: shiftAnim }] },
      ]}
    >
      {reorderMode ? (
        <>
          <View style={styles.dragArea} {...panResponder.panHandlers}>
            <Text accessible={false} aria-hidden style={styles.gripIcon}>⋮⋮</Text>
            <View style={styles.rowBody}>
              <Text style={styles.timeText}>
                {index + 1}/{total}{timeLabel ? " · " + timeLabel : ""}
              </Text>
              <Text style={styles.stopName}>{stop.name}</Text>
              {!!stop.note && <Text style={styles.stopSub} numberOfLines={1}>{stop.note}</Text>}
            </View>
          </View>
          <View>
            <IconButton icon="up" label={"Đưa " + stop.name + " lên"}
              disabled={disabled || index === 0} onPress={() => onMove(index, index - 1)} />
            <IconButton icon="down" label={"Đưa " + stop.name + " xuống"}
              disabled={disabled || index === total - 1} onPress={() => onMove(index, index + 1)} />
          </View>
        </>
      ) : (
        <>
          <View style={styles.circle}>
            <Text style={styles.circleText}>{index + 1}</Text>
          </View>
          <View style={styles.rowBody}>
            <View style={styles.topLine}>
              <Pressable onPress={() => onEdit(stop)} accessibilityRole="button" disabled={disabled}
                accessibilityHint="Sửa điểm dừng" style={({ pressed }) => [styles.editStop, pressed && styles.pressed]}>
                <Text style={styles.timeText}>{timeLabel || `Điểm dừng ${index + 1}`}</Text>
                <Text style={styles.stopName}>{stop.name}</Text>
                {stop.note ? <Text style={styles.stopSub} numberOfLines={2}>{stop.note}</Text> : null}
              </Pressable>
              <IconButton label={"Xóa điểm dừng " + stop.name} icon="remove"
                disabled={disabled} onPress={() => onRequestDelete(stop)} />
            </View>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel={"Đổi trạng thái, " + stop.name + ", " + meta.label}
                disabled={disabled} onPress={() => onCycleStatus(stop)} style={({ pressed }) => [styles.touch, pressed && styles.pressed]}>
                <View style={[styles.statusChip, { backgroundColor: meta.bg }]}>
                  <Text style={[styles.statusChipText, { color: meta.fg }]}>{meta.label}</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={"Ghi chi phí tại " + stop.name}
                style={({ pressed }) => [styles.charge, pressed && styles.pressed]} onPress={() => onCharge(stop)}>
                <Icon name="expenses" size="inline" color={colors.primaryDark} />
                <Text style={styles.chargeLabel}>Ghi chi phí tại đây</Text>
              </Pressable>
            </View>
          </View>
        </>
      )}
    </Animated.View>
  );
}

export function DraggableStopList({
  stops,
  timeZone,
  reorderMode,
  disabled,
  onEdit,
  onCharge,
  onRequestDelete,
  onChangeStatus,
  onReorder,
  onDragActiveChange,
}: DraggableStopListProps) {
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const dragTranslateY = useRef(new Animated.Value(0)).current;
  const itemHeightsRef = useRef<number[]>([]);
  const draggingIndexRef = useRef<number | null>(null);
  const hoverIndexRef = useRef<number | null>(null);

  function handleMeasureHeight(index: number, height: number) {
    itemHeightsRef.current[index] = height;
  }

  function computeTargetIndex(fromIndex: number, dy: number): number {
    const heights = itemHeightsRef.current;
    const itemSpan = (heights[fromIndex] || 76) + ROW_GAP;
    const stepShift = Math.round(dy / itemSpan);
    const target = fromIndex + stepShift;
    return Math.max(0, Math.min(stops.length - 1, target));
  }

  function handleDragStart(index: number) {
    draggingIndexRef.current = index;
    hoverIndexRef.current = index;
    setDraggingIndex(index);
    setHoverIndex(index);
    dragTranslateY.setValue(0);
    onDragActiveChange(true);
  }

  function handleDragMove(dy: number) {
    const from = draggingIndexRef.current;
    if (from === null) return;
    dragTranslateY.setValue(dy);
    const nextHover = computeTargetIndex(from, dy);
    if (nextHover !== hoverIndexRef.current) {
      hoverIndexRef.current = nextHover;
      setHoverIndex(nextHover);
    }
  }

  function move(from: number, to: number) {
    if (disabled || draggingIndexRef.current !== null || from === to || to < 0 || to >= stops.length) return;
    void onReorder(moveStopInList(stops, from, to));
  }

  function handleDragEnd() {
    const from = draggingIndexRef.current;
    const to = hoverIndexRef.current;

    draggingIndexRef.current = null;
    hoverIndexRef.current = null;
    setDraggingIndex(null);
    setHoverIndex(null);
    dragTranslateY.setValue(0);
    onDragActiveChange(false);

    if (from !== null && to !== null) move(from, to);
  }

  function handleCycleStatus(stop: ItineraryStop) {
    const idx = STATUS_CYCLE.indexOf(stop.status);
    const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
    void onChangeStatus(stop, next);
  }

  const draggedSpan =
    draggingIndex !== null
      ? (itemHeightsRef.current[draggingIndex] || 76) + ROW_GAP
      : 0;

  return (
    <View style={styles.list}>
      {reorderMode && !disabled ? (
        <Text style={styles.reorderHint}>
          Kéo thẻ hoặc dùng nút lên, xuống để đổi thứ tự.
        </Text>
      ) : null}

      {stops.map((stop, index) => {
        let shiftOffset = 0;
        if (draggingIndex !== null && hoverIndex !== null && index !== draggingIndex) {
          if (draggingIndex < hoverIndex && index > draggingIndex && index <= hoverIndex) {
            shiftOffset = -draggedSpan;
          } else if (
            draggingIndex > hoverIndex &&
            index >= hoverIndex &&
            index < draggingIndex
          ) {
            shiftOffset = draggedSpan;
          }
        }

        return (
          <TimelineStopRow
            key={stop.id}
            stop={stop}
            index={index}
            total={stops.length}
            timeZone={timeZone}
            reorderMode={reorderMode}
            isDragging={draggingIndex === index}
            shiftOffset={shiftOffset}
            dragTranslateY={dragTranslateY}
            disabled={disabled}
            onMeasureHeight={handleMeasureHeight}
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragEnd={handleDragEnd}
            onMove={move}
            onEdit={onEdit}
            onCharge={onCharge}
            onRequestDelete={onRequestDelete}
            onCycleStatus={handleCycleStatus}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: ROW_GAP },
  reorderHint: {
    color: colors.primaryDark,
    ...typography.badge,
    marginBottom: 2,
  },
  rowContainer: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
    paddingVertical: spacing.xs,
    zIndex: 1,
  },
  stopCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, paddingBottom: spacing.xs },
  editStop: { flex: 1, minHeight: 48, justifyContent: "center" },
  actions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.xs, justifyContent: "space-between" },
  charge: { flexDirection: "row", alignItems: "center", minHeight: 44, gap: spacing.xs, maxWidth: "100%" },
  chargeLabel: { ...typography.badge, color: colors.primaryDark, flexShrink: 1 },
  pressed: { backgroundColor: colors.primarySoft, borderRadius: radius.sm },
  touch: { maxWidth: "100%", minHeight: 44, justifyContent: "center" },
  rowReorderCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  rowDragging: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderRadius: radius.md,
    borderWidth: 2,
    elevation: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    zIndex: 99,
  },
  dragArea: {
    flexDirection: "row", flex: 1, alignSelf: "stretch",
    gap: spacing.sm, alignItems: "center", minHeight: 44,
  },
  gripIcon: { color: colors.primary, ...typography.section },
  circle: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    borderRadius: 17,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  circleText: { color: colors.primaryDark, ...typography.label },
  rowBody: { flex: 1 },
  topLine: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  timeText: { color: colors.primary, ...typography.label },
  statusChip: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  statusChipText: { ...typography.badge },
  stopName: {
    color: colors.ink,
    ...typography.subtitle,
    marginTop: 2,
  },
  stopSub: {
    color: colors.muted,
    ...typography.caption,
    marginTop: 2,
  },
});
