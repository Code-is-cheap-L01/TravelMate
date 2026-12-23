import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors } from "../../constants/theme";
import { useCollaborativeItinerary } from "../../hooks/useCollaborativeItinerary";
import { apiBaseUrl } from "../../services/api";
import type { ItineraryStop, Trip } from "../../types/itinerary";
import {
  type TripPhase,
  formatShortDate,
  formatTripDateRange,
  getDateForTripDay,
  getTripPhase,
  getTripPhaseLabel,
  getTripTotalDays,
  getVietnameseWeekday,
  validateDisplayName,
} from "../../utils/itineraryValidation";
import { DraggableStopList } from "./DraggableStopList";
import { InviteMembersModal } from "./InviteMembersModal";
import { ItineraryHourlyView } from "./ItineraryHourlyView";
import { JoinTripModal } from "./JoinTripModal";
import { StopFormModal } from "./StopFormModal";
import { TripFormModal } from "./TripFormModal";

type TripDetailTab = "overview" | "itinerary";
type ItinerarySubTab = "timeline" | "hourly";

function TripCoverBanner({
  title,
  badge,
  height = 112,
}: {
  title?: string;
  badge?: string;
  height?: number;
}) {
  return (
    <View style={[styles.coverBanner, { height }]}>
      <View style={styles.coverGlow} />
      <View style={styles.coverHillBack} />
      <View style={styles.coverHillFront} />
      {badge ? (
        <View style={styles.coverBadge}>
          <Text style={styles.coverBadgeText}>{badge}</Text>
        </View>
      ) : null}
      {title ? (
        <Text style={styles.coverTitle} numberOfLines={1}>
          {title}
        </Text>
      ) : null}
    </View>
  );
}

export function ItineraryModuleScreen() {
  const vm = useCollaborativeItinerary();

  const [guestNameInput, setGuestNameInput] = useState("");
  const [guestError, setGuestError] = useState<string | null>(null);
  const [creatingGuest, setCreatingGuest] = useState(false);

  const [viewMode, setViewMode] = useState<"list" | "detail">("list");
  const [listFilter, setListFilter] = useState<TripPhase>("upcoming");
  const [detailTab, setDetailTab] = useState<TripDetailTab>("itinerary");
  const [itinerarySubTab, setItinerarySubTab] =
    useState<ItinerarySubTab>("timeline");
  const [reorderMode, setReorderMode] = useState(false);
  const [isDraggingStop, setIsDraggingStop] = useState(false);

  const [tripModalVisible, setTripModalVisible] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);

  const [stopModalVisible, setStopModalVisible] = useState(false);
  const [editingStop, setEditingStop] = useState<ItineraryStop | null>(null);
  const [pendingDeleteStop, setPendingDeleteStop] =
    useState<ItineraryStop | null>(null);
  const [deletingStop, setDeletingStop] = useState(false);

  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [joinModalVisible, setJoinModalVisible] = useState(false);

  const [renameModalVisible, setRenameModalVisible] = useState(false);
  const [renameInput, setRenameInput] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);

  // Auto-open Join modal when Deep Link arrives
  useEffect(() => {
    if (vm.pendingInviteCode && vm.session) {
      setJoinModalVisible(true);
    }
  }, [vm.pendingInviteCode, vm.session]);

  // Turn off reorder mode if switching day or tab
  useEffect(() => {
    setReorderMode(false);
  }, [vm.activeDay, detailTab, itinerarySubTab]);

  // If currently selected trip is removed/deleted, return to trip list
  useEffect(() => {
    if (!vm.selectedTrip && viewMode === "detail") {
      setViewMode("list");
    }
  }, [vm.selectedTrip, viewMode]);

  const filteredTrips = useMemo(
    () =>
      vm.trips.filter(
        (trip) => getTripPhase(trip.startDate, trip.endDate) === listFilter,
      ),
    [vm.trips, listFilter],
  );

  async function handleStartGuest() {
    const check = validateDisplayName(guestNameInput);
    if (!check.valid) {
      setGuestError(check.error ?? "Tên hiển thị không hợp lệ.");
      return;
    }

    setGuestError(null);
    setCreatingGuest(true);
    try {
      await vm.startGuestSession(check.value);
      setGuestNameInput("");
    } catch (err) {
      setGuestError(
        err instanceof Error
          ? err.message
          : "Không thể tạo phiên khách. Kiểm tra kết nối backend.",
      );
    } finally {
      setCreatingGuest(false);
    }
  }

  async function handleSaveRename() {
    const check = validateDisplayName(renameInput);
    if (!check.valid) {
      setRenameError(check.error ?? "Tên không hợp lệ.");
      return;
    }
    setRenameError(null);
    setRenaming(true);
    try {
      await vm.updateGuestName(check.value);
      setRenameModalVisible(false);
    } catch (err) {
      setRenameError(
        err instanceof Error ? err.message : "Không thể đổi tên hiển thị.",
      );
    } finally {
      setRenaming(false);
    }
  }

  async function handleConfirmDeleteStop() {
    if (!pendingDeleteStop) return;
    setDeletingStop(true);
    try {
      await vm.deleteStop(pendingDeleteStop);
      setPendingDeleteStop(null);
    } finally {
      setDeletingStop(false);
    }
  }

  function confirmDeleteTrip(trip: Trip) {
    Alert.alert(
      "Lưu trữ chuyến đi?",
      `Chuyến đi "${trip.name}" sẽ bị lưu trữ và ẩn khỏi danh sách của cả nhóm.`,
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Lưu trữ",
          style: "destructive",
          onPress: async () => {
            await vm.deleteTrip(trip.id);
            setViewMode("list");
          },
        },
      ],
    );
  }

  function confirmSignOutGuest() {
    Alert.alert(
      "Đổi tài khoản khách?",
      "Phiên khách hiện tại sẽ được xóa khỏi máy này để bạn đăng nhập bằng tên khác.",
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Đổi phiên",
          style: "destructive",
          onPress: async () => {
            await vm.signOutGuest();
            setViewMode("list");
          },
        },
      ],
    );
  }

  function openTrip(tripId: string, tab: TripDetailTab) {
    setDetailTab(tab);
    setViewMode("detail");
    void vm.selectTrip(tripId);
  }

  if (vm.initializing) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={styles.centerText}>Đang tải lịch trình...</Text>
      </View>
    );
  }

  // ---------------- GUEST ENTRY VIEW ----------------
  if (!vm.session) {
    return (
      <ScrollView
        contentContainerStyle={styles.guestPage}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.guestCard}>
          <Text style={styles.guestKicker}>TRAVELMATE · CHẾ ĐỘ KHÁCH</Text>
          <Text style={styles.guestTitle}>Bắt đầu lập lịch trình cùng nhóm</Text>
          <Text style={styles.guestSubtitle}>
            Nhập tên hiển thị của bạn để tạo chuyến đi, mời bạn bè qua mã QR /
            Deep Link và đồng bộ lịch trình theo thời gian thực.
          </Text>

          {vm.pendingInviteCode ? (
            <View style={styles.pendingInviteBox}>
              <Text style={styles.pendingInviteText}>
                Bạn có lời mời tham gia chuyến đi (mã: {vm.pendingInviteCode}).
                Nhập tên để tiếp tục.
              </Text>
            </View>
          ) : null}

          <Text style={styles.fieldLabel}>Tên hiển thị</Text>
          <TextInput
            style={[styles.input, guestError && styles.inputError]}
            value={guestNameInput}
            onChangeText={(text) => {
              setGuestNameInput(text);
              setGuestError(null);
            }}
            placeholder="Ví dụ: An, Bình, Minh Anh..."
            placeholderTextColor={colors.muted}
            maxLength={40}
          />
          {guestError ? (
            <Text style={styles.errorInline}>{guestError}</Text>
          ) : null}

          <Pressable
            onPress={() => void handleStartGuest()}
            disabled={creatingGuest}
            style={[styles.primaryBtn, creatingGuest && styles.btnDisabled]}
          >
            {creatingGuest ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.primaryBtnText}>Tiếp tục</Text>
            )}
          </Pressable>

          <Text style={styles.apiCaption}>{apiBaseUrl}</Text>
        </View>
      </ScrollView>
    );
  }

  const realtimePill = !vm.isOnline
    ? { label: "Offline", dot: "#D97706", bg: "#FEF3C7", fg: "#B45309" }
    : vm.realtimeState === "connected"
      ? { label: "Live", dot: "#059669", bg: "#D1FAE5", fg: "#047857" }
      : {
          label: "Sync...",
          dot: colors.primary,
          bg: colors.primarySoft,
          fg: colors.primaryDark,
        };

  const detailHeaderTitle =
    detailTab === "overview" ? "Tổng quan chuyến đi" : "Lịch trình";

  const activeDayDate = vm.selectedTrip
    ? getDateForTripDay(vm.selectedTrip.startDate, vm.activeDay)
    : "";
  const activeDayWeekday = getVietnameseWeekday(activeDayDate);
  const activeMembers = vm.members.filter((m) => m.status === "active");

  return (
    <View style={styles.root}>
      {/* HEADER */}
      {viewMode === "list" || !vm.selectedTrip ? (
        <View style={styles.headerBar}>
          <Pressable
            onPress={() => {
              setRenameInput(vm.session?.user.displayName ?? "");
              setRenameError(null);
              setRenameModalVisible(true);
            }}
            style={styles.headerLeftChip}
          >
            <Text style={styles.headerLeftChipText} numberOfLines={1}>
              {vm.session.user.displayName} ✎
            </Text>
          </Pressable>
          <Text style={styles.headerTitle}>Chuyến đi của tôi</Text>
          <Pressable
            onPress={confirmSignOutGuest}
            style={styles.headerRightBtn}
            accessibilityLabel="Đổi phiên khách"
          >
            <Text style={styles.headerRightIcon}>⇄</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.headerBar}>
          <Pressable
            onPress={() => {
              setReorderMode(false);
              setViewMode("list");
            }}
            style={styles.backBtn}
          >
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {detailHeaderTitle}
          </Text>
          <View
            style={[styles.liveBadge, { backgroundColor: realtimePill.bg }]}
          >
            <View
              style={[styles.liveDot, { backgroundColor: realtimePill.dot }]}
            />
            <Text style={[styles.liveText, { color: realtimePill.fg }]}>
              {realtimePill.label}
            </Text>
          </View>
        </View>
      )}

      {/* TOAST */}
      {vm.toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{vm.toast}</Text>
        </View>
      ) : null}

      {/* SCREEN 1: TRIP LIST (matches Figma Trip list) */}
      {viewMode === "list" || !vm.selectedTrip ? (
        <>
          {/* 3 Filter Tabs */}
          <View style={styles.underlineTabs}>
            {(
              [
                { key: "upcoming", label: "Sắp tới" },
                { key: "ongoing", label: "Đang diễn ra" },
                { key: "past", label: "Đã kết thúc" },
              ] as const
            ).map((tab) => {
              const active = listFilter === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setListFilter(tab.key)}
                  style={[
                    styles.underlineTab,
                    active && styles.underlineTabActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.underlineTabText,
                      active && styles.underlineTabTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {vm.bannerError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{vm.bannerError}</Text>
                <Pressable
                  onPress={() => void vm.loadTrips()}
                  style={styles.retryLinkBtn}
                >
                  <Text style={styles.retryLinkText}>Thử kết nối lại</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Primary Create + Join buttons */}
            <Pressable
              onPress={() => {
                setEditingTrip(null);
                setTripModalVisible(true);
              }}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>+ Tạo chuyến đi</Text>
            </Pressable>

            <Pressable
              onPress={() => setJoinModalVisible(true)}
              style={styles.softBtn}
            >
              <Text style={styles.softBtnText}>
                Tham gia bằng mã mời / Deep Link
              </Text>
            </Pressable>

            {vm.loadingTrips ? (
              <View style={styles.emptyBlock}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.emptySub}>Đang tải danh sách chuyến đi...</Text>
              </View>
            ) : filteredTrips.length === 0 ? (
              <View style={styles.emptyBlock}>
                <Text style={styles.emptyTitle}>
                  {vm.trips.length === 0
                    ? "Chưa có chuyến đi nào"
                    : `Không có chuyến đi "${getTripPhaseLabel(listFilter).toLowerCase()}"`}
                </Text>
                <Text style={styles.emptySub}>
                  {vm.trips.length === 0
                    ? "Tạo chuyến đi đầu tiên hoặc nhập mã mời từ bạn bè để bắt đầu."
                    : "Chuyển sang tab khác hoặc tạo thêm một hành trình mới."}
                </Text>
              </View>
            ) : (
              filteredTrips.map((trip) => {
                const days = getTripTotalDays(trip.startDate, trip.endDate);
                const phase = getTripPhase(trip.startDate, trip.endDate);
                return (
                  <View key={trip.id} style={styles.tripCard}>
                    <TripCoverBanner
                      title={trip.name}
                      badge={trip.myRole === "owner" ? "Trưởng đoàn" : "Thành viên"}
                    />
                    <Text style={styles.tripCardDate}>
                      {formatTripDateRange(trip.startDate, trip.endDate)}
                    </Text>
                    <Text style={styles.tripCardMeta}>
                      {days} ngày • {trip.memberCount ?? 1} thành viên •{" "}
                      {getTripPhaseLabel(phase)}
                    </Text>

                    <View style={styles.tripCardActions}>
                      <Pressable
                        onPress={() => openTrip(trip.id, "itinerary")}
                        style={styles.tripPrimaryBtn}
                      >
                        <Text style={styles.tripPrimaryBtnText}>
                          Xem lịch trình
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => openTrip(trip.id, "overview")}
                        style={styles.tripSoftBtn}
                      >
                        <Text style={styles.tripSoftBtnText}>Chi tiết</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        </>
      ) : (
        /* SCREEN 2: TRIP DETAIL (Tổng quan | Lịch trình) */
        <>
          <View style={styles.underlineTabs}>
            {(
              [
                { key: "overview", label: "Tổng quan" },
                { key: "itinerary", label: "Lịch trình" },
              ] as const
            ).map((tab) => {
              const active = detailTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setDetailTab(tab.key)}
                  style={[
                    styles.underlineTab,
                    active && styles.underlineTabActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.underlineTabText,
                      active && styles.underlineTabTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.detailContent}
            scrollEnabled={!isDraggingStop}
            showsVerticalScrollIndicator={false}
          >
            {vm.bannerError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{vm.bannerError}</Text>
                <Pressable
                  onPress={() => {
                    if (vm.selectedTripId) {
                      void vm.loadTripDetail(vm.selectedTripId);
                    }
                  }}
                  style={styles.retryLinkBtn}
                >
                  <Text style={styles.retryLinkText}>Thử kết nối lại</Text>
                </Pressable>
              </View>
            ) : null}

            {vm.conflictMessage ? (
              <View style={styles.conflictBox}>
                <Text style={styles.conflictTitle}>Dữ liệu đã thay đổi</Text>
                <Text style={styles.conflictBody}>{vm.conflictMessage}</Text>
                <Pressable
                  onPress={() => {
                    vm.setConflictMessage(null);
                    if (vm.selectedTripId) {
                      void vm.loadTripDetail(vm.selectedTripId);
                    }
                  }}
                  style={styles.conflictBtn}
                >
                  <Text style={styles.conflictBtnText}>Tải lại bản mới nhất</Text>
                </Pressable>
              </View>
            ) : null}

            {/* TAB 1: TỔNG QUAN (matches Figma Trip overview) */}
            {detailTab === "overview" ? (
              <View style={styles.sectionGap}>
                <TripCoverBanner
                  height={160}
                  badge={vm.isOwner ? "Trưởng đoàn" : "Thành viên"}
                />

                <View>
                  <Text style={styles.overviewTitle}>
                    {vm.selectedTrip.name}
                  </Text>
                  <Text style={styles.overviewDate}>
                    {formatTripDateRange(
                      vm.selectedTrip.startDate,
                      vm.selectedTrip.endDate,
                    )}{" "}
                    • {vm.totalDays} ngày
                  </Text>
                </View>

                <View style={styles.overviewBlock}>
                  <View style={styles.overviewBlockHead}>
                    <Text style={styles.overviewHeading}>Thành viên</Text>
                    <Pressable onPress={() => setInviteModalVisible(true)}>
                      <Text style={styles.overviewLink}>Quản lý & Mời ›</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.overviewBody}>
                    {activeMembers.length > 0
                      ? activeMembers.map((m) => m.displayName).join(" • ")
                      : vm.session.user.displayName}
                  </Text>
                </View>

                <View style={styles.overviewBlock}>
                  <Text style={styles.overviewHeading}>Kế hoạch chuyến đi</Text>
                  <Text style={styles.overviewBody}>
                    {vm.totalDays} ngày • {vm.stops.length} điểm dừng •{" "}
                    {getTripPhaseLabel(
                      getTripPhase(
                        vm.selectedTrip.startDate,
                        vm.selectedTrip.endDate,
                      ),
                    )}
                  </Text>
                </View>

                <View style={styles.stackedBtns}>
                  <Pressable
                    onPress={() => setDetailTab("itinerary")}
                    style={styles.primaryBtn}
                  >
                    <Text style={styles.primaryBtnText}>Xem lịch trình</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setInviteModalVisible(true)}
                    style={styles.softBtn}
                  >
                    <Text style={styles.softBtnText}>Mời thành viên</Text>
                  </Pressable>
                </View>

                {/* Subtle management row */}
                <View style={styles.manageRow}>
                  {vm.isOwner ? (
                    <>
                      <Pressable
                        onPress={() => {
                          setEditingTrip(vm.selectedTrip);
                          setTripModalVisible(true);
                        }}
                      >
                        <Text style={styles.manageLink}>Sửa chuyến đi</Text>
                      </Pressable>
                      <Text style={styles.manageDot}>•</Text>
                      <Pressable
                        onPress={() => confirmDeleteTrip(vm.selectedTrip!)}
                      >
                        <Text style={styles.manageDanger}>Lưu trữ chuyến</Text>
                      </Pressable>
                    </>
                  ) : (
                    <Pressable onPress={() => setInviteModalVisible(true)}>
                      <Text style={styles.manageDanger}>Rời chuyến đi</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            ) : null}

            {/* TAB 2: LỊCH TRÌNH (matches Figma Itinerary timeline / calendar / empty) */}
            {detailTab === "itinerary" ? (
              <View style={styles.sectionGap}>
                {/* Sub-tabs: Timeline | Lịch theo giờ */}
                <View style={styles.subTabsRow}>
                  <Pressable
                    onPress={() => setItinerarySubTab("timeline")}
                    style={[
                      styles.subTab,
                      itinerarySubTab === "timeline" && styles.subTabActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.subTabText,
                        itinerarySubTab === "timeline" &&
                          styles.subTabTextActive,
                      ]}
                    >
                      Timeline
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setItinerarySubTab("hourly")}
                    style={[
                      styles.subTab,
                      itinerarySubTab === "hourly" && styles.subTabActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.subTabText,
                        itinerarySubTab === "hourly" && styles.subTabTextActive,
                      ]}
                    >
                      Lịch theo giờ
                    </Text>
                  </Pressable>
                </View>

                {/* Date Pills (20/11 | 21/11 | 22/11...) */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.datePillsRow}
                >
                  {Array.from({ length: vm.totalDays }, (_, idx) => idx + 1).map(
                    (dayNum) => {
                      const active = vm.activeDay === dayNum;
                      const dateShort = formatShortDate(
                        getDateForTripDay(vm.selectedTrip!.startDate, dayNum),
                      );
                      return (
                        <Pressable
                          key={dayNum}
                          onPress={() => vm.setActiveDay(dayNum)}
                          style={[
                            styles.datePill,
                            active && styles.datePillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.datePillText,
                              active && styles.datePillTextActive,
                            ]}
                          >
                            {dateShort}
                          </Text>
                        </Pressable>
                      );
                    },
                  )}
                </ScrollView>

                {vm.loadingDetail ? (
                  <View style={styles.emptyBlock}>
                    <ActivityIndicator color={colors.primary} />
                    <Text style={styles.emptySub}>Đang tải điểm dừng...</Text>
                  </View>
                ) : vm.currentDayStops.length === 0 ? (
                  /* Empty itinerary screen (matches Figma Empty itinerary) */
                  <View style={styles.emptyItinerary}>
                    <Text style={styles.emptyTitle}>Chưa có điểm dừng</Text>
                    <Text style={styles.emptySub}>
                      Thêm địa điểm đầu tiên để bắt đầu lên kế hoạch cho Ngày{" "}
                      {vm.activeDay}.
                    </Text>
                    <Pressable
                      onPress={() => {
                        setEditingStop(null);
                        setStopModalVisible(true);
                      }}
                      style={[styles.primaryBtn, { width: "100%", marginTop: 10 }]}
                    >
                      <Text style={styles.primaryBtnText}>
                        + Thêm điểm dừng
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    <Text style={styles.dayHeading}>
                      Ngày {vm.activeDay}
                      {activeDayWeekday ? ` · ${activeDayWeekday}` : ""},{" "}
                      {formatShortDate(activeDayDate)}
                    </Text>

                    {itinerarySubTab === "timeline" ? (
                      <DraggableStopList
                        stops={vm.currentDayStops}
                        timeZone={vm.selectedTrip.timeZone}
                        reorderMode={reorderMode}
                        disabled={!vm.isOnline}
                        onEdit={(stop) => {
                          setEditingStop(stop);
                          setStopModalVisible(true);
                        }}
                        onRequestDelete={(stop) => setPendingDeleteStop(stop)}
                        onChangeStatus={(stop, nextStatus) =>
                          vm.quickChangeStopStatus(stop, nextStatus)
                        }
                        onReorder={(ordered) =>
                          vm.reorderDayStops(vm.activeDay, ordered)
                        }
                        onDragActiveChange={setIsDraggingStop}
                      />
                    ) : (
                      <ItineraryHourlyView
                        stops={vm.currentDayStops}
                        timeZone={vm.selectedTrip.timeZone}
                        onEdit={(stop) => {
                          setEditingStop(stop);
                          setStopModalVisible(true);
                        }}
                      />
                    )}

                    <View style={styles.stackedBtns}>
                      <Pressable
                        onPress={() => {
                          setEditingStop(null);
                          setStopModalVisible(true);
                        }}
                        style={styles.primaryBtn}
                      >
                        <Text style={styles.primaryBtnText}>
                          + Thêm điểm dừng
                        </Text>
                      </Pressable>

                      {itinerarySubTab === "timeline" &&
                      vm.currentDayStops.length > 1 ? (
                        <Pressable
                          onPress={() => setReorderMode((v) => !v)}
                          style={styles.softBtn}
                        >
                          <Text style={styles.softBtnText}>
                            {reorderMode
                              ? "Hoàn tất sắp xếp"
                              : "Sắp xếp điểm dừng"}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </>
                )}
              </View>
            ) : null}
          </ScrollView>
        </>
      )}

      {/* MODALS */}
      <TripFormModal
        visible={tripModalVisible}
        editingTrip={editingTrip}
        onClose={() => setTripModalVisible(false)}
        onSubmit={async (input) => {
          if (editingTrip) {
            await vm.updateTrip(input);
          } else {
            const created = await vm.createTrip(input);
            setListFilter(getTripPhase(created.startDate, created.endDate));
            setDetailTab("itinerary");
            setViewMode("detail");
          }
        }}
      />

      <StopFormModal
        visible={stopModalVisible}
        trip={vm.selectedTrip}
        defaultDay={vm.activeDay}
        editingStop={editingStop}
        allStops={vm.stops}
        onClose={() => setStopModalVisible(false)}
        onSubmit={async (payload) => {
          if (editingStop) {
            await vm.updateStop(editingStop, payload);
          } else {
            await vm.createStop(payload);
          }
        }}
        onRequestDelete={(stop) => setPendingDeleteStop(stop)}
      />

      <InviteMembersModal
        visible={inviteModalVisible}
        trip={vm.selectedTrip}
        members={vm.members}
        currentUserId={vm.session.user.id}
        isOwner={vm.isOwner}
        latestInvite={vm.latestInvite}
        onClose={() => setInviteModalVisible(false)}
        onCreateInvite={vm.createInvite}
        onRevokeInvite={vm.revokeInvite}
        onRemoveMember={vm.removeMember}
        onTransferOwner={vm.transferOwner}
        onLeaveTrip={async () => {
          await vm.leaveCurrentTrip();
          setViewMode("list");
        }}
      />

      <JoinTripModal
        visible={joinModalVisible}
        initialCode={vm.pendingInviteCode}
        onClose={() => {
          setJoinModalVisible(false);
          vm.clearPendingInviteCode();
        }}
        onJoin={async (code) => {
          await vm.joinTripByCode(code);
          setDetailTab("itinerary");
          setViewMode("detail");
        }}
      />

      {/* DELETE STOP CONFIRMATION DIALOG (matches Figma Delete stop) */}
      <Modal
        visible={Boolean(pendingDeleteStop)}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingDeleteStop(null)}
      >
        <View style={styles.dialogOverlay}>
          <Pressable
            style={styles.dialogBackdrop}
            onPress={() => setPendingDeleteStop(null)}
          />
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Xóa điểm dừng?</Text>
            <Text style={styles.dialogBody}>
              Bạn có chắc muốn xóa {pendingDeleteStop?.name} khỏi lịch trình
              không?
            </Text>
            <View style={styles.dialogActions}>
              <Pressable
                onPress={() => setPendingDeleteStop(null)}
                disabled={deletingStop}
                style={styles.dialogCancelBtn}
              >
                <Text style={styles.dialogCancelText}>Hủy</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirmDeleteStop()}
                disabled={deletingStop}
                style={styles.dialogDeleteBtn}
              >
                {deletingStop ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.dialogDeleteText}>Xóa</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* RENAME GUEST MODAL */}
      <Modal
        visible={renameModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameModalVisible(false)}
      >
        <View style={styles.dialogOverlay}>
          <Pressable
            style={styles.dialogBackdrop}
            onPress={() => setRenameModalVisible(false)}
          />
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Đổi tên hiển thị</Text>
            <TextInput
              style={[styles.input, renameError && styles.inputError]}
              value={renameInput}
              onChangeText={(t) => {
                setRenameInput(t);
                setRenameError(null);
              }}
              placeholder="Nhập tên hiển thị mới"
              placeholderTextColor={colors.muted}
              maxLength={40}
            />
            {renameError ? (
              <Text style={styles.errorInline}>{renameError}</Text>
            ) : null}
            <View style={styles.dialogActions}>
              <Pressable
                onPress={() => setRenameModalVisible(false)}
                style={styles.dialogCancelBtn}
              >
                <Text style={styles.dialogCancelText}>Hủy</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleSaveRename()}
                disabled={renaming}
                style={styles.dialogConfirmBtn}
              >
                {renaming ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.dialogDeleteText}>Lưu</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.surface, flex: 1 },
  centerBox: {
    alignItems: "center",
    backgroundColor: colors.surface,
    flex: 1,
    gap: 12,
    justifyContent: "center",
    padding: 24,
  },
  centerText: { color: colors.muted, fontSize: 14, fontWeight: "700" },
  guestPage: {
    backgroundColor: colors.background,
    flexGrow: 1,
    justifyContent: "center",
    padding: 22,
  },
  guestCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 20,
    borderWidth: 1,
    padding: 22,
  },
  guestKicker: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  guestTitle: {
    color: colors.ink,
    fontSize: 23,
    fontWeight: "900",
    lineHeight: 29,
    marginTop: 10,
  },
  guestSubtitle: {
    color: colors.muted,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 8,
  },
  pendingInviteBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    marginTop: 14,
    padding: 12,
  },
  pendingInviteText: {
    color: colors.primaryDark,
    fontSize: 12.5,
    fontWeight: "700",
    lineHeight: 18,
  },
  fieldLabel: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 8,
    marginTop: 18,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 15,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  inputError: { borderColor: colors.danger },
  errorInline: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 6,
  },
  apiCaption: {
    color: colors.muted,
    fontSize: 11.5,
    marginTop: 14,
    textAlign: "center",
  },
  headerBar: {
    alignItems: "center",
    backgroundColor: colors.surface,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 54,
    paddingHorizontal: 16,
  },
  headerTitle: {
    color: colors.ink,
    flex: 1,
    fontSize: 17.5,
    fontWeight: "800",
    textAlign: "center",
  },
  headerLeftChip: {
    maxWidth: 96,
    paddingVertical: 4,
  },
  headerLeftChipText: {
    color: colors.primary,
    fontSize: 12.5,
    fontWeight: "800",
  },
  headerRightBtn: {
    alignItems: "flex-end",
    justifyContent: "center",
    width: 64,
  },
  headerRightIcon: { color: colors.muted, fontSize: 18, fontWeight: "800" },
  backBtn: {
    alignItems: "flex-start",
    justifyContent: "center",
    width: 58,
  },
  backIcon: { color: colors.primary, fontSize: 28, fontWeight: "600", marginTop: -2 },
  liveBadge: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  liveDot: { borderRadius: 3.5, height: 7, width: 7 },
  liveText: { fontSize: 10.5, fontWeight: "800" },
  toast: {
    backgroundColor: colors.ink,
    borderRadius: 12,
    marginHorizontal: 18,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  toastText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  underlineTabs: {
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    paddingHorizontal: 18,
  },
  underlineTab: {
    alignItems: "center",
    borderBottomColor: "transparent",
    borderBottomWidth: 2,
    flex: 1,
    paddingVertical: 11,
  },
  underlineTabActive: { borderBottomColor: colors.primary },
  underlineTabText: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
  underlineTabTextActive: { color: colors.primary, fontWeight: "800" },
  listContent: { gap: 14, padding: 18, paddingBottom: 32 },
  detailContent: { gap: 16, padding: 18, paddingBottom: 36 },
  primaryBtn: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 14,
    justifyContent: "center",
    minHeight: 50,
    paddingHorizontal: 16,
  },
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  softBtn: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    borderRadius: 14,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 16,
  },
  softBtnText: { color: colors.primaryDark, fontSize: 14.5, fontWeight: "800" },
  tripCard: {
    gap: 8,
    marginTop: 4,
  },
  coverBanner: {
    backgroundColor: colors.primaryDark,
    borderRadius: 16,
    justifyContent: "flex-end",
    overflow: "hidden",
    padding: 14,
    position: "relative",
  },
  coverGlow: {
    backgroundColor: colors.accent,
    borderRadius: 60,
    height: 90,
    opacity: 0.35,
    position: "absolute",
    right: 26,
    top: -18,
    width: 120,
  },
  coverHillBack: {
    backgroundColor: colors.primary,
    borderRadius: 100,
    bottom: -48,
    height: 110,
    left: -30,
    opacity: 0.75,
    position: "absolute",
    right: 40,
  },
  coverHillFront: {
    backgroundColor: "#0B3B40",
    borderRadius: 90,
    bottom: -56,
    height: 100,
    left: 60,
    opacity: 0.85,
    position: "absolute",
    right: -30,
  },
  coverBadge: {
    backgroundColor: "rgba(255,255,255,0.22)",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    position: "absolute",
    right: 12,
    top: 12,
  },
  coverBadgeText: { color: "#FFFFFF", fontSize: 10.5, fontWeight: "800" },
  coverTitle: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "900",
  },
  tripCardDate: { color: colors.ink, fontSize: 13.5, fontWeight: "700", marginTop: 2 },
  tripCardMeta: { color: colors.muted, fontSize: 12.5 },
  tripCardActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  tripPrimaryBtn: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 12,
    flex: 1,
    justifyContent: "center",
    minHeight: 42,
  },
  tripPrimaryBtnText: { color: "#FFFFFF", fontSize: 13.5, fontWeight: "800" },
  tripSoftBtn: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    flex: 1,
    justifyContent: "center",
    minHeight: 42,
  },
  tripSoftBtnText: { color: colors.primaryDark, fontSize: 13.5, fontWeight: "800" },
  sectionGap: { gap: 16 },
  overviewTitle: { color: colors.ink, fontSize: 23, fontWeight: "900" },
  overviewDate: { color: colors.muted, fontSize: 13.5, marginTop: 4 },
  overviewBlock: { gap: 4 },
  overviewBlockHead: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  overviewHeading: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  overviewLink: { color: colors.primary, fontSize: 13, fontWeight: "800" },
  overviewBody: { color: colors.muted, fontSize: 13.5, lineHeight: 20 },
  stackedBtns: { gap: 10, marginTop: 4 },
  manageRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    marginTop: 4,
  },
  manageLink: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  manageDot: { color: colors.muted },
  manageDanger: { color: colors.danger, fontSize: 13, fontWeight: "700" },
  subTabsRow: {
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
  },
  subTab: {
    alignItems: "center",
    borderBottomColor: "transparent",
    borderBottomWidth: 2,
    flex: 1,
    paddingBottom: 9,
  },
  subTabActive: { borderBottomColor: colors.primary },
  subTabText: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  subTabTextActive: { color: colors.primary, fontWeight: "800" },
  datePillsRow: { gap: 8, paddingVertical: 2 },
  datePill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  datePillActive: { backgroundColor: colors.primarySoft },
  datePillText: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  datePillTextActive: { color: colors.primaryDark, fontWeight: "800" },
  dayHeading: { color: colors.ink, fontSize: 17, fontWeight: "900" },
  emptyBlock: {
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 32,
  },
  emptyItinerary: {
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 42,
  },
  emptyTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: "900",
    textAlign: "center",
  },
  emptySub: {
    color: colors.muted,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: "center",
  },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    gap: 6,
    padding: 12,
  },
  errorBannerText: { color: colors.danger, fontSize: 12.5, fontWeight: "700" },
  retryLinkBtn: { alignSelf: "flex-start" },
  retryLinkText: {
    color: colors.danger,
    fontSize: 12.5,
    fontWeight: "900",
    textDecorationLine: "underline",
  },
  conflictBox: {
    backgroundColor: "#FFF3E6",
    borderColor: "#F6C99E",
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    padding: 12,
  },
  conflictTitle: { color: "#B45309", fontSize: 13, fontWeight: "900" },
  conflictBody: { color: "#9A3412", fontSize: 12.5 },
  conflictBtn: {
    alignSelf: "flex-start",
    backgroundColor: "#D97706",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  conflictBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  dialogOverlay: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  dialogBackdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
  },
  dialogCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    maxWidth: 340,
    padding: 20,
    width: "100%",
  },
  dialogTitle: { color: colors.ink, fontSize: 18, fontWeight: "900" },
  dialogBody: {
    color: colors.muted,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 8,
  },
  dialogActions: { flexDirection: "row", gap: 10, marginTop: 18 },
  dialogCancelBtn: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    flex: 1,
    justifyContent: "center",
    minHeight: 44,
  },
  dialogCancelText: {
    color: colors.primaryDark,
    fontSize: 14,
    fontWeight: "800",
  },
  dialogDeleteBtn: {
    alignItems: "center",
    backgroundColor: colors.danger,
    borderRadius: 12,
    flex: 1,
    justifyContent: "center",
    minHeight: 44,
  },
  dialogConfirmBtn: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 12,
    flex: 1,
    justifyContent: "center",
    minHeight: 44,
  },
  dialogDeleteText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});
