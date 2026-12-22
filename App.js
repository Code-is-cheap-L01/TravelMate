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
  Platform,
  StatusBar,
  ActivityIndicator,
  Alert,
  Switch,
} from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { COLORS, RADIUS, SPACING } from "./src/constants/theme";
import {
  initDatabase,
  loadAllAppData,
  saveExpenseWithQueue,
  updateActivityStatusWithQueue,
  updateMemberBankInfo,
  updateExpenseSyncStatus,
  createSqliteSyncStorage,
  resetDemoData,
} from "./src/db/database";
import {
  createSyncQueueEngine,
  createMockServerAdapter,
  createHttpServerAdapter,
} from "./src/services/syncQueueCore";
import { buildSettlementSummary } from "./src/utils/debtSettlement";
import { generateId } from "./src/utils/id";
import { formatVnd, formatDurationSeconds } from "./src/utils/format";
import SyncQueueBanner from "./src/components/SyncQueueBanner";
import ExpenseBottomSheet from "./src/components/ExpenseBottomSheet";
import VietQRModal from "./src/components/VietQRModal";

const STATUS_LABEL = {
  planned: { text: "Sắp tới", bg: COLORS.primaryLight, color: COLORS.primary },
  in_progress: {
    text: "Đang diễn ra",
    bg: COLORS.warningLight,
    color: COLORS.warning,
  },
  completed: {
    text: "Đã xong",
    bg: COLORS.successLight,
    color: COLORS.success,
  },
};

const QUEUE_STATUS_META = {
  pending: {
    text: "Chờ đồng bộ",
    bg: COLORS.warningLight,
    color: COLORS.warning,
  },
  syncing: {
    text: "Đang gửi...",
    bg: COLORS.primaryLight,
    color: COLORS.primary,
  },
  synced: {
    text: "Đã đồng bộ",
    bg: COLORS.successLight,
    color: COLORS.success,
  },
  conflict: {
    text: "Xung đột (409)",
    bg: COLORS.dangerLight,
    color: COLORS.danger,
  },
  failed: { text: "Lỗi dữ liệu", bg: COLORS.dangerLight, color: COLORS.danger },
  resolved_discarded: {
    text: "Đã bỏ (giữ server)",
    bg: "#E5E7EB",
    color: COLORS.inkMuted,
  },
};

export default function App() {
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState("");
  const [activeTab, setActiveTab] = useState("itinerary"); // itinerary | expense | sync

  const [trip, setTrip] = useState(null);
  const [members, setMembers] = useState([]);
  const [activities, setActivities] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [queue, setQueue] = useState([]);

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

  // Neu co cau hinh EXPO_PUBLIC_API_URL thi dung HTTP that, khong thi dung mock server co Idempotency
  const serverAdapterRef = useRef(null);
  if (!serverAdapterRef.current) {
    const apiUrl = process.env.EXPO_PUBLIC_API_URL;
    serverAdapterRef.current = apiUrl
      ? createHttpServerAdapter(apiUrl)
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

  const refreshFromSqlite = useCallback(async () => {
    const data = await loadAllAppData();
    setTrip(data.trip);
    setMembers(data.members);
    setActivities(data.activities);
    setExpenses(data.expenses);
    setQueue(data.queue);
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
        await refreshFromSqlite();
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
      } finally {
        setIsSyncing(false);
      }
    },
    [refreshFromSqlite, showToast],
  );

  // Khoi tao SQLite local khi mo app
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await initDatabase();
        if (mounted) await refreshFromSqlite();
      } catch (err) {
        if (mounted) setDbError(err?.message || "Không khởi tạo được SQLite.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshFromSqlite]);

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
    if (!loading && isEffectivelyOnline) {
      triggerSync({ silent: true });
    }
  }, [loading, isEffectivelyOnline, triggerSync]);

  // Vong lap thu lai tu dong moi 3 giay neu co muc dang cho backoff khi dang online
  useEffect(() => {
    const interval = setInterval(() => {
      if (!loading && onlineRef.current) {
        triggerSync({ silent: true });
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [loading, triggerSync]);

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

  // OPTIMISTIC UI: Cap nhat giao dien + SQLite NGAY LAP TUC, day vao Sync Queue sau
  async function handleSaveExpense(payload) {
    const nowMs = Date.now();
    const expenseId = generateId("exp");
    const mutationId = generateId("mut");

    const newExpense = {
      id: expenseId,
      tripId: trip.id,
      activityId: payload.activityId,
      activityName: payload.activityName,
      title: payload.title,
      amountVnd: payload.amountVnd,
      payerMemberId: payload.payerMemberId,
      splits: payload.splits,
      entryDurationMs: payload.entryDurationMs,
      syncStatus: "pending",
      occurredAt: new Date(nowMs).toISOString(),
    };

    const queueItem = {
      mutationId,
      entityType: "expense",
      entityId: expenseId,
      operation: "create",
      payload: newExpense,
      baseVersion: null,
      status: "pending",
      retryCount: 0,
      nextRetryAtMs: 0,
      lastError: null,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    // 1. Cap nhat UI tuc thi (Optimistic UI) & dong Bottom Sheet
    setExpenseSheet({ visible: false, activity: null });
    setLastPayerId(payload.payerMemberId);
    setExpenses((prev) => [newExpense, ...prev]);
    setQueue((prev) => [queueItem, ...prev]);

    const sec = formatDurationSeconds(payload.entryDurationMs);
    const fastTag = payload.entryDurationMs <= 10000 ? "✓ ≤ 10s" : "";
    showToast(`Đã lưu ${formatVnd(payload.amountVnd)} trong ${sec} ${fastTag}`);

    // 2. Ghi xuong SQLite local ben vung
    await saveExpenseWithQueue(newExpense, payload.splits, queueItem);

    // 3. Neu dang co mang thi day nen len server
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

    // Optimistic UI
    setActivities((prev) =>
      prev.map((a) =>
        a.id === activity.id
          ? { ...a, status: nextStatus, version: (a.version || 1) + 1 }
          : a,
      ),
    );
    setQueue((prev) => [queueItem, ...prev]);

    await updateActivityStatusWithQueue(activity.id, nextStatus, queueItem);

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
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>
          Đang khởi tạo SQLite Offline-First...
        </Text>
      </View>
    );
  }

  if (dbError) {
    return (
      <View style={styles.centerScreen}>
        <Text style={{ color: COLORS.danger, fontWeight: "700", fontSize: 16 }}>
          Lỗi mở Local Database
        </Text>
        <Text
          style={{ color: COLORS.inkMuted, marginTop: 6, textAlign: "center" }}
        >
          {dbError}
        </Text>
      </View>
    );
  }

  const topPad =
    Platform.OS === "android" ? (StatusBar.currentHeight || 28) + 6 : 50;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.card} />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: topPad }]}>
        <View>
          <Text style={styles.brand}>
            Travel<Text style={{ color: COLORS.primary }}>Mate</Text>
          </Text>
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
        simulateOffline={simulateOffline}
        pendingCount={pendingCount}
        conflictCount={conflictCount}
        isSyncing={isSyncing}
        onToggleOffline={() => setSimulateOffline((v) => !v)}
        onSyncNow={() => triggerSync({ ignoreBackoff: true })}
      />

      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      {/* MAIN CONTENT */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === "itinerary" && (
          <View>
            <View style={styles.infoStrip}>
              <Text style={styles.infoStripText}>
                Bấm <Text style={{ fontWeight: "800" }}>"+ Ghi chi"</Text> tại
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
                <Text style={[styles.statVal, { color: COLORS.secondary }]}>
                  {settlement.stats.naiveTransferCount} →{" "}
                  {settlement.stats.optimizedTransferCount}
                </Text>
              </View>
            </View>

            {/* NET BALANCES */}
            <Text style={styles.sectionTitle}>
              1. Số dư ròng từng thành viên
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
                    <View>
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
                            ? COLORS.success
                            : neg
                              ? COLORS.danger
                              : COLORS.inkMuted,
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
                    color: COLORS.success,
                    fontWeight: "700",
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
                <View key={e.id} style={styles.card}>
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
                    <Text style={{ fontWeight: "700" }}>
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
                    {e.entryDurationMs > 0 && (
                      <View
                        style={[
                          styles.statusPill,
                          {
                            backgroundColor:
                              e.entryDurationMs <= 10000
                                ? COLORS.secondaryLight
                                : COLORS.warningLight,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            {
                              color:
                                e.entryDurationMs <= 10000
                                  ? COLORS.secondary
                                  : COLORS.warning,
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
            <View style={styles.card}>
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
                  trackColor={{ false: "#D1D5DB", true: COLORS.warning }}
                />
              </View>

              <Text
                style={[styles.switchTitle, { marginTop: 12, marginBottom: 6 }]}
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
                        serverMode === m.key && { color: "#FFFFFF" },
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
            </View>

            <Text style={styles.sectionTitle}>
              Hàng đợi đồng bộ SQLite ({queue.length} bản ghi)
            </Text>

            {queue.length === 0 ? (
              <View style={styles.card}>
                <Text style={{ color: COLORS.inkMuted, textAlign: "center" }}>
                  Chưa có thay đổi mới trong hàng đợi. Hãy thử bật "Giả lập mất
                  sóng 4G" rồi ghi 1 khoản chi bên tab Lịch trình!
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
                        {item.operation.toUpperCase()} {item.entityType}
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
                      ID: {item.mutationId} • Thử lại: {item.retryCount} lần
                    </Text>
                    {item.lastError ? (
                      <Text style={styles.queueErrorText}>
                        {item.lastError}
                      </Text>
                    ) : null}

                    {item.status === "conflict" && (
                      <View style={[styles.activityActions, { marginTop: 10 }]}>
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
                        style={[styles.secondaryActionBtn, { marginTop: 8 }]}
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

      {/* BOTTOM NAVIGATION */}
      <View style={styles.tabBar}>
        {[
          { key: "itinerary", label: "Lịch trình" },
          { key: "expense", label: "Chi phí & Nợ" },
          {
            key: "sync",
            label: pendingCount > 0 ? `Đồng bộ (${pendingCount})` : "Đồng bộ",
          },
        ].map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.tabItem}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {tab.label}
              </Text>
              {active && <View style={styles.tabIndicator} />}
            </TouchableOpacity>
          );
        })}
      </View>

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
    backgroundColor: COLORS.surface,
  },
  centerScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: COLORS.surface,
  },
  loadingText: {
    marginTop: 12,
    color: COLORS.inkMuted,
    fontWeight: "600",
  },
  header: {
    backgroundColor: COLORS.card,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.ink,
  },
  tripSub: {
    fontSize: 12.5,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  quickAddHeaderBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  quickAddHeaderText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
  },
  toast: {
    marginHorizontal: SPACING.lg,
    marginBottom: 6,
    backgroundColor: "#111827",
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  toastText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "600",
    textAlign: "center",
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 24,
  },
  infoStrip: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  infoStripText: {
    color: COLORS.primaryDark,
    fontSize: 12.5,
    lineHeight: 18,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  dayTag: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.inkMuted,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  activityTitle: {
    fontSize: 16.5,
    fontWeight: "800",
    color: COLORS.ink,
    marginTop: 6,
  },
  activitySub: {
    fontSize: 12.5,
    color: COLORS.inkMuted,
    marginTop: 3,
  },
  linkedExpenseText: {
    fontSize: 12.5,
    color: COLORS.secondary,
    fontWeight: "700",
    marginTop: 6,
  },
  activityActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  primaryActionBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: "center",
  },
  primaryActionText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
  },
  secondaryActionBtn: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: "center",
  },
  secondaryActionText: {
    color: COLORS.ink,
    fontWeight: "700",
    fontSize: 13,
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: SPACING.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statLabel: {
    fontSize: 12,
    color: COLORS.inkMuted,
    fontWeight: "600",
  },
  statVal: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.primary,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.ink,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  sectionCardTitle: {
    fontSize: 15.5,
    fontWeight: "800",
    color: COLORS.ink,
    marginBottom: 10,
  },
  balanceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 9,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  memberName: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.ink,
  },
  memberSub: {
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  netVal: {
    fontSize: 15,
    fontWeight: "800",
  },
  transferCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.sm,
    borderWidth: 1.5,
    borderColor: COLORS.primarySoft,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  transferTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.ink,
  },
  transferAmount: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.primary,
    marginTop: 2,
  },
  transferNote: {
    fontSize: 11.5,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  qrBtn: {
    backgroundColor: COLORS.secondary,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  qrBtnText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
  },
  expenseTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.ink,
    flex: 1,
  },
  expenseAmount: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.primary,
  },
  badgeLine: {
    flexDirection: "row",
    gap: 6,
    marginTop: 8,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 6,
  },
  switchTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.ink,
  },
  switchSub: {
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  modeRow: {
    flexDirection: "row",
    gap: 6,
  },
  modeBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    alignItems: "center",
    backgroundColor: COLORS.surface,
  },
  modeBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  modeBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.ink,
  },
  syncActionsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 14,
  },
  dangerOutlineBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.danger,
    alignItems: "center",
  },
  dangerOutlineText: {
    color: COLORS.danger,
    fontWeight: "700",
    fontSize: 13,
  },
  mutationTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.ink,
  },
  queueErrorText: {
    color: COLORS.danger,
    fontSize: 12,
    marginTop: 6,
    fontWeight: "600",
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingBottom: Platform.OS === "ios" ? 22 : 8,
    paddingTop: 10,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.inkMuted,
  },
  tabTextActive: {
    color: COLORS.primary,
  },
  tabIndicator: {
    width: 24,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.primary,
  },
});
