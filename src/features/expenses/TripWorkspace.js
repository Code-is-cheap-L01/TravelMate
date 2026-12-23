import { SegmentTabs } from "../../shared/Navigation";
import { Button } from "../../shared/Primitives";
import { createClient } from "../../api/client";
import { useExpenseStore } from "../../store/expenseStore";
import React, {
  useEffect,
  useState,
  useRef,
  useMemo,
  useCallback,
} from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Switch,
} from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { colors, spacing, radius, typography, fonts } from "../../shared/theme";
import {
  updateMemberBankInfo,
  updateExpenseSyncStatus,
  createSqliteSyncStorage,
  resetDemoData,
} from "./storage/database";
import {
  createSyncQueueEngine,
  createMockServerAdapter,
  createHttpServerAdapter,
} from "./sync/syncQueueCore";
import { buildSettlementSummary } from "./utils/debtSettlement";
import { generateId } from "./utils/id";
import { formatVnd, formatDurationSeconds } from "./utils/format";
import SyncQueueBanner from "./sync/SyncQueueBanner";
import ExpenseBottomSheet from "./ExpenseBottomSheet";
import VietQRModal from "./vietqr/VietQRModal";

const STATUS_LABEL = {
  planned: { text: "Sắp tới", bg: colors.primarySoft, color: colors.primary },
  in_progress: {
    text: "Đang diễn ra",
    bg: colors.warningSoft,
    color: colors.warning,
  },
  completed: {
    text: "Đã xong",
    bg: colors.successSoft,
    color: colors.success,
  },
};

const mockSync = !process.env.EXPO_PUBLIC_SYNC_API_URL;
const QUEUE_STATUS_META = {
  pending: {
    text: "Chờ đồng bộ",
    bg: colors.warningSoft,
    color: colors.warning,
  },
  syncing: {
    text: "Đang gửi...",
    bg: colors.primarySoft,
    color: colors.primary,
  },
  synced: {
    text: mockSync ? "Đã lưu trên máy" : "Đã đồng bộ",
    bg: colors.successSoft,
    color: colors.success,
  },
  conflict: {
    text: "Xung đột (409)",
    bg: colors.dangerSoft,
    color: colors.danger,
  },
  failed: { text: "Lỗi dữ liệu", bg: colors.dangerSoft, color: colors.danger },
  resolved_discarded: {
    text: "Đã bỏ (giữ server)",
    bg: colors.border,
    color: colors.muted,
  },
};

const showDebug = __DEV__ && mockSync && process.env.EXPO_PUBLIC_SHOW_SYNC_DEBUG === "true";

export default function TripWorkspace() {
  const { ledger, error: dbError, load, refresh: refreshFromSqlite, save, updateActivity } = useExpenseStore();
  const ready = !!ledger;
  const hasPending = ledger?.queue.some(item => item.status === "pending") ?? false;
  const loading = !ready && !dbError;
  const { trip, members = [], activities = [], expenses = [], queue = [] } = ledger ?? {};
  const sections = ["itinerary", "expense", "sync"];
  const [activeTab, setActiveTab] = useState("expense"); // itinerary | expense | sync

  const [realOnline, setRealOnline] = useState(true);
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [serverMode, setServerMode] = useState("ok"); // 'ok' | 'network_500' | 'conflict_409'
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState("");
  const [lastPayerId, setLastPayerId] = useState("m-an");

  const [expenseSheet, setExpenseSheet] = useState({
    visible: false,
    activity: null,
  });
  const [qrTransfer, setQrTransfer] = useState(null);

  const isEffectivelyOnline = realOnline && !simulateOffline;
  const onlineRef = useRef(isEffectivelyOnline);
  onlineRef.current = isEffectivelyOnline;

  const serverAdapterRef = useRef(null);
  if (!serverAdapterRef.current) {
    const apiUrl = process.env.EXPO_PUBLIC_SYNC_API_URL;
    serverAdapterRef.current = apiUrl
      ? createHttpServerAdapter(createClient(apiUrl))
      : createMockServerAdapter({ mode: "ok" });
  }

  const syncEngineRef = useRef(null);
  if (!syncEngineRef.current) {
    syncEngineRef.current = createSyncQueueEngine({
      storage: createSqliteSyncStorage(),
      onStatusChange: async (item) => {
        if (item.entityType === "expense") {
          const nextExpenseStatus =
            item.status === "synced"
              ? "synced"
              : item.status === "conflict"
                ? "conflict"
                : item.status === "failed"
                  ? "failed"
                  : "pending";
          await updateExpenseSyncStatus(item.entityId, nextExpenseStatus);
        }
      },
    });
  }

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? "" : curr));
    }, 3200);
  }, []);

  const triggerSync = useCallback(
    async ({ ignoreBackoff = false, silent = false } = {}) => {
      if (!onlineRef.current) {
        if (!silent) showToast("Đang mất mạng — giữ nguyên trong hàng đợi.");
        return;
      }
      setIsSyncing(true);
      try {
        const res = await syncEngineRef.current.flush({
          isOnline: onlineRef.current,
          serverAdapter: serverAdapterRef.current,
          ignoreBackoff,
        });
        if (res.processed > 0) await refreshFromSqlite();
        if (!silent && !res.skipped && res.processed > 0) {
          if (res.synced > 0 && res.retried === 0 && res.conflicts === 0) {
            showToast(`Đã đồng bộ ${res.synced} thay đổi lên server ✓`);
          } else if (res.conflicts > 0) {
            showToast(
              `Phát hiện ${res.conflicts} xung đột (409) — mở tab Đồng bộ để chọn!`,
            );
          } else if (res.retried > 0) {
            showToast(
              `Lỗi server — sẽ tự thử lại (${res.retried} mục đang chờ).`,
            );
          }
        }
      } catch {
        showToast("Chưa thể đồng bộ. Hãy thử lại sau.");
      } finally {
        setIsSyncing(false);
      }
    },
    [refreshFromSqlite, showToast],
  );

  useEffect(() => { void load(); }, [load]);

  // Lang nghe trang thai mang that bang NetInfo
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(
        state.isConnected && state.isInternetReachable !== false,
      );
      setRealOnline(online);
    });
    return () => unsubscribe();
  }, []);

  // Khi co mang tro lai (hoac vua tat che do gia lap Offline), tu dong chay Background Sync Queue
  useEffect(() => {
    if (hasPending && isEffectivelyOnline) {
      triggerSync({ silent: true });
    }
  }, [hasPending, isEffectivelyOnline, triggerSync]);

  // Vong lap thu lai tu dong moi 3 giay neu co muc dang cho backoff khi dang online
  useEffect(() => {
    if (!hasPending) return;
    const interval = setInterval(() => {
      if (onlineRef.current) {
        triggerSync({ silent: true });
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [hasPending, triggerSync]);

  const settlement = useMemo(() => {
    if (members.length === 0) {
      return {
        balances: [],
        transfers: [],
        stats: {
          naiveTransferCount: 0,
          optimizedTransferCount: 0,
          savedCount: 0,
          totalExpenseVnd: 0,
        },
      };
    }
    try {
      return buildSettlementSummary(
        members,
        expenses,
        trip?.tripCode || "TRAVELMATE",
      );
    } catch {
      return {
        balances: [],
        transfers: [],
        stats: {
          naiveTransferCount: 0,
          optimizedTransferCount: 0,
          savedCount: 0,
          totalExpenseVnd: 0,
        },
      };
    }
  }, [members, expenses, trip]);

  const pendingCount = useMemo(
    () =>
      queue.filter((q) => q.status === "pending" || q.status === "syncing")
        .length,
    [queue],
  );
  const conflictCount = useMemo(
    () => queue.filter((q) => q.status === "conflict").length,
    [queue],
  );

  async function handleSaveExpense(payload) {
    await save(trip.id, payload);
    setExpenseSheet({ visible: false, activity: null });
    setLastPayerId(payload.payerMemberId);

    showToast(`Đã lưu ${formatVnd(payload.amountVnd)} vào sổ chi phí.`);

    if (onlineRef.current) {
      triggerSync({ ignoreBackoff: true, silent: true });
    }
  }

  async function handleCompleteActivity(activity, openExpenseAfter) {
    const nextStatus =
      activity.status === "completed" ? "planned" : "completed";
    const nowMs = Date.now();
    const queueItem = {
      mutationId: generateId("mut"),
      entityType: "itineraryStop",
      entityId: activity.id,
      operation: "update",
      payload: { status: nextStatus },
      baseVersion: activity.version || 1,
      status: "pending",
      retryCount: 0,
      nextRetryAtMs: 0,
      lastError: null,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    try {
      await updateActivity(queueItem);
    } catch {
      showToast("Không thể lưu trạng thái chặng.");
      return;
    }

    if (openExpenseAfter) {
      setExpenseSheet({ visible: true, activity });
    } else if (onlineRef.current) {
      triggerSync({ ignoreBackoff: true, silent: true });
    }
  }

  async function handleUpdateRecipientBank(memberId, bankInfo) {
    await updateMemberBankInfo(memberId, bankInfo);
    await refreshFromSqlite();
    setQrTransfer((prev) =>
      prev && prev.toMemberId === memberId
        ? {
            ...prev,
            toBankBin: bankInfo.bankBin,
            toBankShortName: bankInfo.bankShortName,
            toAccountNumber: bankInfo.accountNumber,
            toAccountName: bankInfo.accountName,
          }
        : prev,
    );
    showToast("Đã lưu STK vào SQLite!");
  }

  function handleChangeServerMode(nextMode) {
    setServerMode(nextMode);
    if (serverAdapterRef.current.setMode) {
      serverAdapterRef.current.setMode(nextMode);
    }
    showToast(
      nextMode === "ok"
        ? "Server giả lập: Hoạt động bình thường"
        : nextMode === "network_500"
          ? "Server giả lập: Đang lỗi 503 (sẽ tự backoff retry)"
          : "Server giả lập: Đang trả xung đột 409",
    );
  }

  async function handleResolveConflict(mutationId, strategy) {
    await syncEngineRef.current.resolveConflict(mutationId, strategy);
    await refreshFromSqlite();
    if (strategy === "retry_overwrite" && onlineRef.current) {
      // Doi ve che do ok de nguoi dung thay qua trinh gui lai thanh cong
      if (serverMode === "conflict_409") handleChangeServerMode("ok");
      setTimeout(() => triggerSync({ ignoreBackoff: true }), 150);
    }
  }

  async function handleRetryOne(mutationId) {
    await syncEngineRef.current.retryNow(mutationId);
    await refreshFromSqlite();
    triggerSync({ ignoreBackoff: true });
  }

  function handleResetDemo() {
    Alert.alert(
      "Reset dữ liệu mẫu?",
      "Thao tác này sẽ xóa toàn bộ dữ liệu test hiện tại trong SQLite và khôi phục chuyến Đà Lạt ban đầu.",
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            await resetDemoData();
            await refreshFromSqlite();
            showToast("Đã khôi phục dữ liệu mẫu ban đầu!");
          },
        },
      ],
    );
  }

  function getMemberName(id) {
    return members.find((m) => m.id === id)?.name || id;
  }

  if (loading) {
    return (
      <View style={styles.centerScreen}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>
          Đang khởi tạo SQLite Offline-First...
        </Text>
      </View>
    );
  }

  if (dbError) {
    return (
      <View style={styles.centerScreen}>
        <Text style={{ color: colors.danger, ...typography.subtitle }}>
          Không mở được sổ chi phí
        </Text>
        <Text
          style={{ color: colors.muted, marginTop: spacing.sm, textAlign: "center" }}
        >
          {dbError}
        </Text>
        <Button label="Thử lại" onPress={load} />
      </View>
    );
  }


  return (
    <View style={styles.root}>

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: spacing.md }]}>
        <View style={styles.rowContent}>
          <Text style={styles.brand}>Chi phí mẫu</Text>
          <Text style={styles.tripSub}>
            {trip?.name} • {trip?.dateRange}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.quickAddHeaderBtn}
          onPress={() => setExpenseSheet({ visible: true, activity: null })}
        >
          <Text style={styles.quickAddHeaderText}>+ Chi phí</Text>
        </TouchableOpacity>
      </View>

      {/* OFFLINE / SYNC STATUS BANNER */}
      <SyncQueueBanner
        isEffectivelyOnline={isEffectivelyOnline}
        mockSync={mockSync}
        simulateOffline={simulateOffline}
        pendingCount={pendingCount}
        conflictCount={conflictCount}
        isSyncing={isSyncing}
        onToggleOffline={showDebug ? () => setSimulateOffline((v) => !v) : undefined}
        onSyncNow={() => triggerSync({ ignoreBackoff: true })}
      />

      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      {/* EXPENSE TABS */}
      <SegmentTabs
        labels={["Theo chặng", "Chi phí & Nợ", pendingCount ? "Đồng bộ (" + pendingCount + ")" : "Đồng bộ"]}
        selected={sections.indexOf(activeTab)}
        onSelect={index => setActiveTab(sections[index])}
      />

      {/* MAIN CONTENT */}
      <ScrollView
        key={activeTab}
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === "itinerary" && (
          <View>
            <View style={styles.infoStrip}>
              <Text style={styles.infoStripText}>
                Bấm <Text style={{ fontFamily: fonts.bold }}>"+ Ghi chi"</Text> tại
                bất kỳ điểm dừng nào để mở form đã điền sẵn tên địa điểm & chọn
                hết thành viên (≤ 10 giây).
              </Text>
            </View>

            {activities.map((a) => {
              const st = STATUS_LABEL[a.status] || STATUS_LABEL.planned;
              const linkedCount = expenses.filter(
                (e) => e.activityId === a.id,
              ).length;
              const linkedTotal = expenses
                .filter((e) => e.activityId === a.id)
                .reduce((s, e) => s + e.amountVnd, 0);

              return (
                <View key={a.id} style={styles.card}>
                  <View style={styles.cardTopRow}>
                    <Text style={styles.dayTag}>
                      Ngày {a.dayNumber} • {a.timeLabel}
                    </Text>
                    <View
                      style={[styles.statusPill, { backgroundColor: st.bg }]}
                    >
                      <Text
                        style={[styles.statusPillText, { color: st.color }]}
                      >
                        {st.text}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.activityTitle}>{a.name}</Text>
                  <Text style={styles.activitySub}>{a.locationNote}</Text>

                  {linkedCount > 0 ? (
                    <Text style={styles.linkedExpenseText}>
                      Đã ghi {linkedCount} khoản chi • {formatVnd(linkedTotal)}
                    </Text>
                  ) : null}

                  <View style={styles.activityActions}>
                    <TouchableOpacity
                      style={styles.secondaryActionBtn}
                      onPress={() =>
                        handleCompleteActivity(a, a.status !== "completed")
                      }
                    >
                      <Text style={styles.secondaryActionText}>
                        {a.status === "completed"
                          ? "Đặt lại chưa xong"
                          : "Xong & Ghi chi"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.primaryActionBtn}
                      onPress={() =>
                        setExpenseSheet({ visible: true, activity: a })
                      }
                    >
                      <Text style={styles.primaryActionText}>+ Ghi chi</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {activeTab === "expense" && (
          <View>
            {/* STATS */}
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Tổng chi</Text>
                <Text style={styles.statVal}>
                  {formatVnd(settlement.stats.totalExpenseVnd)}
                </Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Giao dịch rút gọn</Text>
                <Text style={[styles.statVal, { color: colors.secondary }]}>
                  {settlement.stats.naiveTransferCount} →{" "}
                  {settlement.stats.optimizedTransferCount}
                </Text>
              </View>
            </View>

            {/* NET BALANCES */}
            <Text style={styles.sectionTitle}>
              Số dư từng thành viên
            </Text>
            <View style={styles.card}>
              {settlement.balances.map((b, i) => {
                const pos = b.netBalanceVnd > 0;
                const neg = b.netBalanceVnd < 0;
                return (
                  <View
                    key={b.memberId}
                    style={[
                      styles.balanceRow,
                      i < settlement.balances.length - 1 && styles.rowDivider,
                    ]}
                  >
                    <View style={styles.rowContent}>
                      <Text style={styles.memberName}>{b.name}</Text>
                      <Text style={styles.memberSub}>
                        Đã trả: {formatVnd(b.totalPaidVnd)} • Chịu:{" "}
                        {formatVnd(b.totalOwedVnd)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.netVal,
                        {
                          color: pos
                            ? colors.success
                            : neg
                              ? colors.danger
                              : colors.muted,
                        },
                      ]}
                    >
                      {pos ? "+" : ""}
                      {formatVnd(b.netBalanceVnd)}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* OPTIMIZED TRANSFERS + VIETQR */}
            <Text style={styles.sectionTitle}>
              2. Đề xuất chuyển tiền tối ưu (Greedy)
            </Text>
            {settlement.transfers.length === 0 ? (
              <View style={styles.card}>
                <Text
                  style={{
                    color: colors.success,
                    fontFamily: fonts.bold,
                    textAlign: "center",
                  }}
                >
                  Cả nhóm đã cân bằng — không ai nợ ai!
                </Text>
              </View>
            ) : (
              settlement.transfers.map((tx) => (
                <View key={tx.id} style={styles.transferCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.transferTitle}>
                      {tx.fromName} → {tx.toName}
                    </Text>
                    <Text style={styles.transferAmount}>
                      {formatVnd(tx.amountVnd)}
                    </Text>
                    <Text style={styles.transferNote}>
                      Nội dung: {tx.description}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.qrBtn}
                    onPress={() => setQrTransfer(tx)}
                  >
                    <Text style={styles.qrBtnText}>Tạo VietQR</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}

            {/* EXPENSE HISTORY */}
            <Text style={styles.sectionTitle}>
              3. Lịch sử khoản chi ({expenses.length})
            </Text>
            {expenses.map((e) => {
              const st =
                QUEUE_STATUS_META[e.syncStatus] || QUEUE_STATUS_META.pending;
              return (
                <View key={e.id} testID="expense-history-row" style={styles.card}>
                  <View style={styles.cardTopRow}>
                    <Text style={styles.expenseTitle} numberOfLines={1}>
                      {e.title}
                    </Text>
                    <Text style={styles.expenseAmount}>
                      {formatVnd(e.amountVnd)}
                    </Text>
                  </View>
                  <Text style={styles.activitySub}>
                    Trả bởi{" "}
                    <Text style={{ fontFamily: fonts.bold }}>
                      {getMemberName(e.payerMemberId)}
                    </Text>{" "}
                    • Chia {e.splits.length} người
                    {e.activityName ? ` • ${e.activityName}` : ""}
                  </Text>
                  <View style={styles.badgeLine}>
                    <View
                      style={[styles.statusPill, { backgroundColor: st.bg }]}
                    >
                      <Text
                        style={[styles.statusPillText, { color: st.color }]}
                      >
                        {st.text}
                      </Text>
                    </View>
                    {showDebug && e.entryDurationMs > 0 && (
                      <View
                        style={[
                          styles.statusPill,
                          {
                            backgroundColor:
                              e.entryDurationMs <= 10000
                                ? colors.secondarySoft
                                : colors.warningSoft,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            {
                              color:
                                e.entryDurationMs <= 10000
                                  ? colors.secondary
                                  : colors.warning,
                            },
                          ]}
                        >
                          Nhập: {formatDurationSeconds(e.entryDurationMs)}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {activeTab === "sync" && (
          <View>
            {mockSync && (
              <Text style={styles.activitySub}>Chế độ mẫu · Dữ liệu chỉ lưu trên thiết bị này.</Text>
            )}
            {showDebug && <View style={styles.card}>
              <Text style={styles.sectionCardTitle}>
                Điều khiển demo Offline-First
              </Text>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Giả lập mất sóng 4G</Text>
                  <Text style={styles.switchSub}>
                    Mạng thật: {realOnline ? "Có mạng" : "Mất mạng"} • App đang
                    coi là: {isEffectivelyOnline ? "Online" : "Offline"}
                  </Text>
                </View>
                <Switch
                  value={simulateOffline}
                  onValueChange={setSimulateOffline}
                  trackColor={{ false: colors.handle, true: colors.warning }}
                />
              </View>

              <Text
                style={[styles.switchTitle, { marginTop: spacing.md, marginBottom: spacing.sm }]}
              >
                Chế độ server giả lập (để test retry & conflict):
              </Text>
              <View style={styles.modeRow}>
                {[
                  { key: "ok", label: "Bình thường" },
                  { key: "network_500", label: "Lỗi 503" },
                  { key: "conflict_409", label: "Xung đột 409" },
                ].map((m) => (
                  <TouchableOpacity
                    key={m.key}
                    style={[
                      styles.modeBtn,
                      serverMode === m.key && styles.modeBtnActive,
                    ]}
                    onPress={() => handleChangeServerMode(m.key)}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        serverMode === m.key && { color: colors.onPrimary },
                      ]}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.syncActionsRow}>
                <TouchableOpacity
                  style={styles.primaryActionBtn}
                  onPress={() => triggerSync({ ignoreBackoff: true })}
                >
                  <Text style={styles.primaryActionText}>Đồng bộ ngay</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dangerOutlineBtn}
                  onPress={handleResetDemo}
                >
                  <Text style={styles.dangerOutlineText}>Reset dữ liệu</Text>
                </TouchableOpacity>
              </View>
            </View>}

            <Text style={styles.sectionTitle}>
              Hàng đợi đồng bộ ({queue.length} bản ghi)
            </Text>

            {queue.length === 0 ? (
              <View style={styles.card}>
                <Text style={{ color: colors.muted, textAlign: "center" }}>
                  Không có thay đổi đang chờ đồng bộ.
                </Text>
              </View>
            ) : (
              queue.map((item) => {
                const meta =
                  QUEUE_STATUS_META[item.status] || QUEUE_STATUS_META.pending;
                return (
                  <View key={item.mutationId} style={styles.card}>
                    <View style={styles.cardTopRow}>
                      <Text style={styles.mutationTitle}>
                        {showDebug
                          ? item.operation.toUpperCase() + " " + item.entityType
                          : item.payload?.title || (item.entityType === "expense" ? "Khoản chi" : "Cập nhật chặng")}
                      </Text>
                      <View
                        style={[
                          styles.statusPill,
                          { backgroundColor: meta.bg },
                        ]}
                      >
                        <Text
                          style={[styles.statusPillText, { color: meta.color }]}
                        >
                          {meta.text}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.activitySub}>
                      {showDebug ? "ID: " + item.mutationId + " • " : ""}Thử lại: {item.retryCount} lần
                    </Text>
                    {item.lastError ? (
                      <Text style={styles.queueErrorText}>
                        {showDebug ? item.lastError : "Chưa thể đồng bộ thay đổi này."}
                      </Text>
                    ) : null}

                    {item.status === "conflict" && (
                      <View style={[styles.activityActions, { marginTop: spacing.sm }]}>
                        <TouchableOpacity
                          style={styles.secondaryActionBtn}
                          onPress={() =>
                            handleResolveConflict(
                              item.mutationId,
                              "keep_server",
                            )
                          }
                        >
                          <Text style={styles.secondaryActionText}>
                            Bỏ (giữ server)
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.primaryActionBtn}
                          onPress={() =>
                            handleResolveConflict(
                              item.mutationId,
                              "retry_overwrite",
                            )
                          }
                        >
                          <Text style={styles.primaryActionText}>
                            Áp dụng lại
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {(item.status === "pending" ||
                      item.status === "failed") && (
                      <TouchableOpacity
                        style={[styles.secondaryActionBtn, { marginTop: spacing.sm }]}
                        onPress={() => handleRetryOne(item.mutationId)}
                      >
                        <Text style={styles.secondaryActionText}>
                          Gửi thử lại ngay
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      {/* MODALS */}
      <ExpenseBottomSheet
        visible={expenseSheet.visible}
        activity={expenseSheet.activity}
        members={members}
        defaultPayerId={lastPayerId}
        onClose={() => setExpenseSheet({ visible: false, activity: null })}
        onSave={handleSaveExpense}
      />

      <VietQRModal
        visible={Boolean(qrTransfer)}
        transfer={qrTransfer}
        onClose={() => setQrTransfer(null)}
        onUpdateRecipientBank={handleUpdateRecipientBank}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centerScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
    backgroundColor: colors.background,
  },
  loadingText: {
    marginTop: spacing.md,
    color: colors.muted,
    fontFamily: fonts.bold,
  },
  rowContent: { flex: 1, marginRight: spacing.sm },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: {
    ...typography.title,
    color: colors.ink,
  },
  tripSub: {
    ...typography.caption,
    color: colors.muted,
    marginTop: spacing.xxs,
  },
  quickAddHeaderBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  quickAddHeaderText: {
    color: colors.onPrimary,
    ...typography.label,
  },
  toast: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.inverse,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  toastText: {
    color: colors.onPrimary,
    ...typography.badge,
    textAlign: "center",
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  infoStrip: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  infoStripText: {
    color: colors.primaryDark,
    ...typography.caption,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  dayTag: {
    ...typography.badge,
    color: colors.muted,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  statusPillText: {
    ...typography.badge,
  },
  activityTitle: {
    ...typography.subtitle,
    color: colors.ink,
    marginTop: spacing.sm,
  },
  activitySub: {
    ...typography.caption,
    color: colors.muted,
    marginTop: 3,
  },
  linkedExpenseText: {
    ...typography.badge,
    color: colors.secondary,
    marginTop: spacing.sm,
  },
  activityActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  primaryActionBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: "center",
  },
  primaryActionText: {
    color: colors.onPrimary,
    ...typography.label,
  },
  secondaryActionBtn: {
    flex: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: "center",
  },
  secondaryActionText: {
    color: colors.ink,
    ...typography.label,
  },
  statsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statLabel: {
    ...typography.badge,
    color: colors.muted,
    },
  statVal: {
    ...typography.section,
    color: colors.primary,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    ...typography.button,
    color: colors.ink,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  sectionCardTitle: {
    ...typography.subtitle,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  balanceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 9,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  memberName: {
    ...typography.button,
    color: colors.ink,
  },
  memberSub: {
    ...typography.caption,
    color: colors.muted,
    marginTop: spacing.xxs,
  },
  netVal: {
    ...typography.button,
  },
  transferCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.primaryBorder,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  transferTitle: {
    ...typography.button,
    color: colors.ink,
  },
  transferAmount: {
    ...typography.section,
    color: colors.primary,
    marginTop: spacing.xxs,
  },
  transferNote: {
    ...typography.caption,
    color: colors.muted,
    marginTop: spacing.xxs,
  },
  qrBtn: {
    backgroundColor: colors.secondary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  qrBtnText: {
    color: colors.onPrimary,
    ...typography.label,
  },
  expenseTitle: {
    ...typography.button,
    color: colors.ink,
    flex: 1,
  },
  expenseAmount: {
    ...typography.button,
    color: colors.primary,
  },
  badgeLine: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  switchTitle: {
    ...typography.label,
    color: colors.ink,
  },
  switchSub: {
    ...typography.caption,
    color: colors.muted,
    marginTop: spacing.xxs,
  },
  modeRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  modeBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    alignItems: "center",
    backgroundColor: colors.background,
  },
  modeBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  modeBtnText: {
    ...typography.badge,
    color: colors.ink,
  },
  syncActionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  dangerOutlineBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: "center",
  },
  dangerOutlineText: {
    color: colors.danger,
    ...typography.label,
  },
  mutationTitle: {
    ...typography.label,
    color: colors.ink,
  },
  queueErrorText: {
    color: colors.danger,
    ...typography.badge,
    marginTop: spacing.sm,
    },
});
