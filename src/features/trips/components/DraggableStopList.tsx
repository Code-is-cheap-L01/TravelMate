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
  onEdit,
  onCharge,
  onRequestDelete,
  onCycleStatus,
}: StopRowProps) {
  const indexRef = useRef(index);
  indexRef.current = index;

  const shiftAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(shiftAnim, {
      toValue: shiftOffset,
      duration: 150,
      useNativeDriver: true,
    }).start();
  }, [shiftAnim, shiftOffset]);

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
      {...(reorderMode ? panResponder.panHandlers : {})}
      onLayout={(e) => onMeasureHeight(index, e.nativeEvent.layout.height)}
      style={[
        styles.rowContainer,
        reorderMode && styles.rowReorderCard,
        isDragging
          ? [
              styles.rowDragging,
              { transform: [{ translateY: dragTranslateY }, { scale: 1.03 }] },
            ]
          : { transform: [{ translateY: shiftAnim }] },
      ]}
    >
      {reorderMode ? (
        <View style={styles.dragHandle}>
          <Text style={styles.gripIcon}>⋮⋮</Text>
        </View>
      ) : null}

      <View style={styles.circle}>
        <Text style={styles.circleText}>{index + 1}</Text>
      </View>

      {reorderMode ? (
        <View style={styles.rowBody}>
          <Text style={styles.timeText}>
            {timeLabel || `Điểm dừng ${index + 1}`}
          </Text>
          <Text style={styles.stopName}>{stop.name}</Text>
          {stop.note ? (
            <Text style={styles.stopSub} numberOfLines={1}>
              {stop.note}
            </Text>
          ) : null}
        </View>
      ) : (
        <Pressable
          onPress={() => onEdit(stop)}
          accessibilityRole="button"
          disabled={disabled}
          style={styles.rowBody}
        >
          <View style={styles.topLine}>
            <Text style={styles.timeText}>
              {timeLabel || `Điểm dừng ${index + 1}`}
            </Text>
            <Pressable
              onPress={event => { event.stopPropagation(); onCycleStatus(stop) }}
              disabled={disabled}
              style={[styles.statusChip, { backgroundColor: meta.bg }]}
            >
              <Text style={[styles.statusChipText, { color: meta.fg }]}>
                {meta.label}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.stopName}>{stop.name}</Text>

          {stop.note ? (
            <Text style={styles.stopSub} numberOfLines={2}>
              {stop.note}
            </Text>
          ) : null}
          <Pressable accessibilityRole="button" style={{ paddingVertical: spacing.sm }}
            onPress={e => { e.stopPropagation(); onCharge(stop) }}>
            <Text style={{ ...typography.badge, color: colors.primaryDark }}>Ghi chi phí tại đây</Text>
          </Pressable>
        </Pressable>
      )}

      {!reorderMode ? (
        <Pressable
          onPress={() => onRequestDelete(stop)}
          disabled={disabled}
          style={styles.deleteIconBtn}
          accessibilityRole="button"
          accessibilityLabel={"Xóa điểm dừng " + stop.name}
        >
          <Text style={styles.deleteIconText}>✕</Text>
        </Pressable>
      ) : null}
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

  function handleDragEnd() {
    const from = draggingIndexRef.current;
    const to = hoverIndexRef.current;

    draggingIndexRef.current = null;
    hoverIndexRef.current = null;
    setDraggingIndex(null);
    setHoverIndex(null);
    dragTranslateY.setValue(0);
    onDragActiveChange(false);

    if (from !== null && to !== null && from !== to) {
      const reordered = moveStopInList(stops, from, to);
      void onReorder(reordered);
    }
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
      {reorderMode ? (
        <Text style={styles.reorderHint}>
          Chạm giữ và kéo thả thẻ lên hoặc xuống để sắp xếp lại lịch trình.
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
  rowReorderCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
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
  dragHandle: {
    alignItems: "center",
    height: 36,
    justifyContent: "center",
    width: 22,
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
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  statusChipText: { ...typography.badge },
  stopName: {
    color: colors.ink,
    ...typography.button,
    marginTop: 2,
  },
  stopSub: {
    color: colors.muted,
    ...typography.caption,
    marginTop: 2,
  },
  deleteIconBtn: {
    alignItems: "center",
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  deleteIconText: { color: colors.muted, ...typography.label },
});
