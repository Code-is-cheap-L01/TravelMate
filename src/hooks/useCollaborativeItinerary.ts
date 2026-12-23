import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import {
  ItineraryApiError,
  acceptTripInviteApi,
  createGuestSessionApi,
  createRealtimeTicketApi,
  createStopApi,
  createTripApi,
  createTripInviteApi,
  deleteStopApi,
  deleteTripApi,
  getTripApi,
  leaveTripApi,
  listStopsApi,
  listTripMembersApi,
  listTripsApi,
  refreshGuestSessionApi,
  removeTripMemberApi,
  reorderStopsApi,
  revokeTripInviteApi,
  transferTripOwnerApi,
  updateMeApi,
  updateStopApi,
  updateTripApi,
} from "../services/itineraryApi";
import {
  clearGuestSession,
  deleteCachedTripDetail,
  loadCachedTripDetail,
  loadCachedTrips,
  loadGuestSession,
  loadSelectedTripId,
  saveCachedTripDetail,
  saveCachedTrips,
  saveGuestSession,
  saveSelectedTripId,
} from "../services/itineraryStorage";
import { TripRealtimeClient } from "../services/realtimeClient";
import type {
  GuestSession,
  ItineraryStop,
  NormalizedStopPayload,
  RealtimeConnectionState,
  StopStatus,
  Trip,
  TripInput,
  TripInvite,
  TripMember,
} from "../types/itinerary";
import {
  extractInviteCode,
  generateUuidV4,
  getTripTotalDays,
} from "../utils/itineraryValidation";

function sortStops(list: ItineraryStop[]): ItineraryStop[] {
  return [...list].sort(
    (a, b) => a.day - b.day || a.position - b.position || a.name.localeCompare(b.name),
  );
}

export function useCollaborativeItinerary() {
  const [initializing, setInitializing] = useState(true);
  const [session, setSession] = useState<GuestSession | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [realtimeState, setRealtimeState] =
    useState<RealtimeConnectionState>("disconnected");

  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);
  const [members, setMembers] = useState<TripMember[]>([]);
  const [stops, setStops] = useState<ItineraryStop[]>([]);
  const [activeDay, setActiveDay] = useState(1);
  const [latestInvite, setLatestInvite] = useState<TripInvite | null>(null);

  const [loadingTrips, setLoadingTrips] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [isUsingCache, setIsUsingCache] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(
    null,
  );

  const sessionRef = useRef<GuestSession | null>(null);
  sessionRef.current = session;

  const selectedTripIdRef = useRef<string | null>(null);
  selectedTripIdRef.current = selectedTripId;

  const realtimeClientRef = useRef<TripRealtimeClient | null>(null);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 3200);
  }, []);

  const handleRefreshSession = useCallback(async (): Promise<string | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const current = sessionRef.current;
    if (!current?.refreshToken) return null;

    const promise = (async () => {
      try {
        const refreshed = await refreshGuestSessionApi(current.refreshToken);
        const updated: GuestSession = {
          ...current,
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken,
          expiresAt: refreshed.expiresAt,
          refreshExpiresAt: refreshed.refreshExpiresAt,
        };
        sessionRef.current = updated;
        setSession(updated);
        await saveGuestSession(updated);
        return updated.accessToken;
      } catch (err) {
        if (err instanceof ItineraryApiError && err.status === 401) {
          setBannerError(
            "Phiên khách đã hết hạn hoặc bị thu hồi. Vui lòng tạo lại phiên khách mới.",
          );
        }
        return null;
      } finally {
        refreshPromiseRef.current = null;
      }
    })();

    refreshPromiseRef.current = promise;
    return promise;
  }, []);

  // Listen to network connectivity
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(
        state.isConnected && state.isInternetReachable !== false,
      );
      setIsOnline(online);
    });
    return () => unsubscribe();
  }, []);

  // Listen to Deep Links: travelmate://join?code=...
  useEffect(() => {
    const handleIncomingUrl = (url: string | null | undefined) => {
      if (!url) return;
      const code = extractInviteCode(url);
      if (code && (url.includes("join") || url.includes("code="))) {
        setPendingInviteCode(code);
      }
    };

    void Linking.getInitialURL().then(handleIncomingUrl).catch(() => undefined);
    const sub = Linking.addEventListener("url", ({ url }) => {
      handleIncomingUrl(url);
    });
    return () => sub.remove();
  }, []);

  const loadTripDetail = useCallback(
    async (tripId: string, options?: { silent?: boolean }) => {
      const currentSession = sessionRef.current;
      if (!currentSession) return;

      if (!options?.silent) {
        setLoadingDetail(true);
      }

      try {
        const [tripData, membersData, stopsData] = await Promise.all([
          getTripApi(currentSession.accessToken, tripId, handleRefreshSession),
          listTripMembersApi(
            currentSession.accessToken,
            tripId,
            handleRefreshSession,
          ),
          listStopsApi(
            currentSession.accessToken,
            tripId,
            undefined,
            handleRefreshSession,
          ),
        ]);

        const sorted = sortStops(stopsData);
        setSelectedTrip(tripData);
        setMembers(membersData);
        setStops(sorted);
        setIsUsingCache(false);
        setBannerError(null);
        setConflictMessage(null);

        const totalDays = getTripTotalDays(tripData.startDate, tripData.endDate);
        setActiveDay((prev) => (prev > totalDays ? 1 : prev));

        setTrips((prev) =>
          prev.map((item) =>
            item.id === tripData.id
              ? {
                  ...tripData,
                  memberCount: membersData.filter((m) => m.status === "active")
                    .length,
                }
              : item,
          ),
        );

        await saveCachedTripDetail({
          trip: tripData,
          members: membersData,
          stops: sorted,
        });
      } catch (err) {
        if (err instanceof ItineraryApiError && err.isNetworkError) {
          const cached = await loadCachedTripDetail(tripId);
          if (cached) {
            setSelectedTrip(cached.trip);
            setMembers(cached.members);
            setStops(sortStops(cached.stops));
            setIsUsingCache(true);
            setBannerError(
              "Đang mất kết nối máy chủ — hiển thị bản lịch trình đã lưu cục bộ.",
            );
          } else {
            setBannerError(err.message);
          }
        } else if (err instanceof ItineraryApiError && err.status === 404) {
          setSelectedTrip(null);
          setSelectedTripId(null);
          await saveSelectedTripId(null);
          await deleteCachedTripDetail(tripId);
          setBannerError(
            "Chuyến đi không còn tồn tại hoặc bạn không còn quyền truy cập.",
          );
        } else {
          setBannerError(
            err instanceof Error
              ? err.message
              : "Không thể tải chi tiết chuyến đi.",
          );
        }
      } finally {
        if (!options?.silent) {
          setLoadingDetail(false);
        }
      }
    },
    [handleRefreshSession],
  );

  const loadTrips = useCallback(
    async (options?: { selectTripId?: string | null; silent?: boolean }) => {
      const currentSession = sessionRef.current;
      if (!currentSession) return;

      if (!options?.silent) {
        setLoadingTrips(true);
      }

      try {
        const list = await listTripsApi(
          currentSession.accessToken,
          handleRefreshSession,
        );
        setTrips(list);
        setIsUsingCache(false);
        setBannerError(null);
        await saveCachedTrips(list);

        const preferredId =
          options?.selectTripId !== undefined
            ? options.selectTripId
            : selectedTripIdRef.current;

        if (preferredId && list.some((t) => t.id === preferredId)) {
          setSelectedTripId(preferredId);
          await saveSelectedTripId(preferredId);
          await loadTripDetail(preferredId, { silent: options?.silent });
        } else if (preferredId === null) {
          setSelectedTripId(null);
          setSelectedTrip(null);
          setMembers([]);
          setStops([]);
          await saveSelectedTripId(null);
        } else if (list.length > 0) {
          const nextId = list[0].id;
          setSelectedTripId(nextId);
          await saveSelectedTripId(nextId);
          await loadTripDetail(nextId, { silent: options?.silent });
        } else {
          setSelectedTripId(null);
          setSelectedTrip(null);
          setMembers([]);
          setStops([]);
          await saveSelectedTripId(null);
        }
      } catch (err) {
        if (err instanceof ItineraryApiError && err.isNetworkError) {
          const cachedList = await loadCachedTrips();
          setTrips(cachedList);
          setIsUsingCache(true);
          setBannerError(
            "Không thể kết nối backend — đang hiển thị dữ liệu đã lưu trên máy.",
          );
          const fallbackId =
            selectedTripIdRef.current ?? cachedList[0]?.id ?? null;
          if (fallbackId) {
            setSelectedTripId(fallbackId);
            const cachedDetail = await loadCachedTripDetail(fallbackId);
            if (cachedDetail) {
              setSelectedTrip(cachedDetail.trip);
              setMembers(cachedDetail.members);
              setStops(sortStops(cachedDetail.stops));
            }
          }
        } else {
          setBannerError(
            err instanceof Error
              ? err.message
              : "Không thể tải danh sách chuyến đi.",
          );
        }
      } finally {
        if (!options?.silent) {
          setLoadingTrips(false);
        }
      }
    },
    [handleRefreshSession, loadTripDetail],
  );

  // Initial bootstrap: restore session + cached trips from SQLite
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedSession, savedTripId, cachedTrips] = await Promise.all([
          loadGuestSession(),
          loadSelectedTripId(),
          loadCachedTrips(),
        ]);
        if (!mounted) return;
        if (cachedTrips.length > 0) {
          setTrips(cachedTrips);
        }
        if (savedSession) {
          sessionRef.current = savedSession;
          setSession(savedSession);
          if (savedTripId) {
            selectedTripIdRef.current = savedTripId;
            setSelectedTripId(savedTripId);
          }
          await loadTrips({ selectTripId: savedTripId });
        }
      } finally {
        if (mounted) setInitializing(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [loadTrips]);

  // Realtime WebSocket subscription for the active trip
  useEffect(() => {
    if (!session || !selectedTripId || !isOnline) {
      realtimeClientRef.current?.disconnect();
      setRealtimeState("disconnected");
      return;
    }

    const client = new TripRealtimeClient({
      getTicket: async () => {
        const activeSession = sessionRef.current;
        if (!activeSession) throw new Error("No active guest session");
        const res = await createRealtimeTicketApi(
          activeSession.accessToken,
          handleRefreshSession,
        );
        return res.ticket;
      },
      onConnectionStateChange: (nextState) => {
        setRealtimeState(nextState);
      },
      onEntityChanged: (event) => {
        if (event.tripId !== selectedTripIdRef.current) return;

        if (event.entityType === "trip" && event.operation === "delete") {
          showToast("Chuyến đi này vừa được trưởng đoàn lưu trữ.");
          void loadTrips({ selectTripId: null });
          return;
        }

        void loadTripDetail(event.tripId, { silent: true });
        if (event.entityType === "itineraryStop") {
          showToast("Lịch trình vừa được cập nhật theo thời gian thực");
        } else if (event.entityType === "tripMember") {
          showToast("Danh sách thành viên vừa thay đổi");
        } else if (event.entityType === "trip") {
          showToast("Thông tin chuyến đi vừa được cập nhật");
        }
      },
      onAccessRevoked: (event) => {
        showToast(event.message || "Quyền truy cập chuyến đi đã thay đổi.");
        void loadTrips({ selectTripId: null });
      },
    });

    realtimeClientRef.current = client;
    client.connect(selectedTripId);

    return () => {
      client.disconnect();
      if (realtimeClientRef.current === client) {
        realtimeClientRef.current = null;
      }
    };
  }, [
    session?.user.id,
    selectedTripId,
    isOnline,
    handleRefreshSession,
    loadTripDetail,
    loadTrips,
    showToast,
  ]);

  // ---------------- ACTIONS ----------------

  const startGuestSession = useCallback(
    async (displayName: string) => {
      const deviceId = sessionRef.current?.deviceId ?? generateUuidV4();
      const created = await createGuestSessionApi(deviceId, displayName);
      sessionRef.current = created;
      setSession(created);
      await saveGuestSession(created);
      setBannerError(null);
      showToast(`Xin chào ${created.user.displayName}!`);
      await loadTrips();
      return created;
    },
    [loadTrips, showToast],
  );

  const updateGuestName = useCallback(
    async (displayName: string) => {
      const current = sessionRef.current;
      if (!current) throw new Error("Chưa có phiên khách.");
      const updatedUser = await updateMeApi(
        current.accessToken,
        displayName,
        handleRefreshSession,
      );
      const nextSession: GuestSession = {
        ...current,
        user: updatedUser,
      };
      sessionRef.current = nextSession;
      setSession(nextSession);
      await saveGuestSession(nextSession);
      if (selectedTripIdRef.current) {
        void loadTripDetail(selectedTripIdRef.current, { silent: true });
      }
      showToast("Đã cập nhật tên hiển thị.");
    },
    [handleRefreshSession, loadTripDetail, showToast],
  );

  const signOutGuest = useCallback(async () => {
    realtimeClientRef.current?.disconnect();
    await clearGuestSession();
    await saveSelectedTripId(null);
    sessionRef.current = null;
    selectedTripIdRef.current = null;
    setSession(null);
    setTrips([]);
    setSelectedTripId(null);
    setSelectedTrip(null);
    setMembers([]);
    setStops([]);
    setLatestInvite(null);
    setBannerError(null);
    setConflictMessage(null);
  }, []);

  const selectTrip = useCallback(
    async (tripId: string | null) => {
      setLatestInvite(null);
      setConflictMessage(null);
      setActiveDay(1);
      selectedTripIdRef.current = tripId;
      setSelectedTripId(tripId);
      await saveSelectedTripId(tripId);
      if (tripId) {
        await loadTripDetail(tripId);
      } else {
        setSelectedTrip(null);
        setMembers([]);
        setStops([]);
      }
    },
    [loadTripDetail],
  );

  const createTrip = useCallback(
    async (input: TripInput) => {
      const current = sessionRef.current;
      if (!current) throw new Error("Vui lòng tạo phiên khách trước.");
      const created = await createTripApi(
        current.accessToken,
        input,
        handleRefreshSession,
      );
      setTrips((prev) => [created, ...prev]);
      setSelectedTripId(created.id);
      selectedTripIdRef.current = created.id;
      setSelectedTrip(created);
      setActiveDay(1);
      await saveSelectedTripId(created.id);
      await loadTripDetail(created.id);
      showToast(`Đã tạo chuyến đi "${created.name}"`);
      return created;
    },
    [handleRefreshSession, loadTripDetail, showToast],
  );

  const updateTrip = useCallback(
    async (input: TripInput) => {
      const current = sessionRef.current;
      if (!current || !selectedTrip) {
        throw new Error("Chưa chọn chuyến đi.");
      }
      try {
        const updated = await updateTripApi(
          current.accessToken,
          selectedTrip.id,
          selectedTrip.version,
          input,
          handleRefreshSession,
        );
        setSelectedTrip(updated);
        setTrips((prev) =>
          prev.map((t) =>
            t.id === updated.id
              ? { ...updated, memberCount: t.memberCount }
              : t,
          ),
        );
        setConflictMessage(null);
        showToast("Đã lưu thông tin chuyến đi.");
        return updated;
      } catch (err) {
        if (err instanceof ItineraryApiError && err.status === 409) {
          setConflictMessage(err.message);
        }
        throw err;
      }
    },
    [handleRefreshSession, selectedTrip, showToast],
  );

  const deleteTrip = useCallback(
    async (tripId: string) => {
      const current = sessionRef.current;
      if (!current) throw new Error("Chưa đăng nhập phiên khách.");
      await deleteTripApi(current.accessToken, tripId, handleRefreshSession);
      await deleteCachedTripDetail(tripId);
      showToast("Đã lưu trữ chuyến đi.");
      await loadTrips({ selectTripId: null });
    },
    [handleRefreshSession, loadTrips, showToast],
  );

  const createInvite = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || !selectedTrip) {
      throw new Error("Chưa chọn chuyến đi.");
    }
    const invite = await createTripInviteApi(
      current.accessToken,
      selectedTrip.id,
      handleRefreshSession,
    );
    setLatestInvite(invite);
    showToast("Đã tạo mã mời dùng 1 lần (hết hạn sau 24 giờ).");
    return invite;
  }, [handleRefreshSession, selectedTrip, showToast]);

  const revokeInvite = useCallback(
    async (inviteId: string) => {
      const current = sessionRef.current;
      if (!current || !selectedTrip) return;
      await revokeTripInviteApi(
        current.accessToken,
        selectedTrip.id,
        inviteId,
        handleRefreshSession,
      );
      setLatestInvite((prev) => (prev?.id === inviteId ? null : prev));
      showToast("Đã thu hồi mã mời.");
    },
    [handleRefreshSession, selectedTrip, showToast],
  );

  const joinTripByCode = useCallback(
    async (inviteCode: string) => {
      const current = sessionRef.current;
      if (!current) throw new Error("Vui lòng tạo phiên khách trước.");
      const member = await acceptTripInviteApi(
        current.accessToken,
        inviteCode,
        handleRefreshSession,
      );
      setPendingInviteCode(null);
      await loadTrips({ selectTripId: member.tripId });
      showToast("Đã tham gia chuyến đi thành công!");
      return member;
    },
    [handleRefreshSession, loadTrips, showToast],
  );

  const leaveCurrentTrip = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || !selectedTrip) return;
    await leaveTripApi(
      current.accessToken,
      selectedTrip.id,
      handleRefreshSession,
    );
    await deleteCachedTripDetail(selectedTrip.id);
    showToast("Bạn đã rời khỏi chuyến đi.");
    await loadTrips({ selectTripId: null });
  }, [handleRefreshSession, loadTrips, selectedTrip, showToast]);

  const removeMember = useCallback(
    async (member: TripMember) => {
      const current = sessionRef.current;
      if (!current || !selectedTrip) return;
      await removeTripMemberApi(
        current.accessToken,
        selectedTrip.id,
        member.id,
        member.version,
        handleRefreshSession,
      );
      await loadTripDetail(selectedTrip.id, { silent: true });
      showToast(`Đã loại ${member.displayName} khỏi chuyến đi.`);
    },
    [handleRefreshSession, loadTripDetail, selectedTrip, showToast],
  );

  const transferOwner = useCallback(
    async (newOwnerMemberId: string) => {
      const current = sessionRef.current;
      if (!current || !selectedTrip) return;
      await transferTripOwnerApi(
        current.accessToken,
        selectedTrip.id,
        selectedTrip.version,
        newOwnerMemberId,
        handleRefreshSession,
      );
      await loadTripDetail(selectedTrip.id, { silent: true });
      showToast("Đã chuyển quyền trưởng đoàn thành công.");
    },
    [handleRefreshSession, loadTripDetail, selectedTrip, showToast],
  );

  const createStop = useCallback(
    async (payload: NormalizedStopPayload) => {
      const current = sessionRef.current;
      if (!current || !selectedTrip) {
        throw new Error("Chưa chọn chuyến đi.");
      }
      const created = await createStopApi(
        current.accessToken,
        selectedTrip.id,
        payload,
        handleRefreshSession,
      );
      setActiveDay(created.day);
      await loadTripDetail(selectedTrip.id, { silent: true });
      showToast(`Đã thêm "${created.name}" vào Ngày ${created.day}`);
      return created;
    },
    [handleRefreshSession, loadTripDetail, selectedTrip, showToast],
  );

  const updateStop = useCallback(
    async (stop: ItineraryStop, payload: Partial<NormalizedStopPayload>) => {
      const current = sessionRef.current;
      if (!current || !selectedTrip) {
        throw new Error("Chưa chọn chuyến đi.");
      }
      try {
        const updated = await updateStopApi(
          current.accessToken,
          selectedTrip.id,
          stop.id,
          stop.version,
          payload,
          handleRefreshSession,
        );
        await loadTripDetail(selectedTrip.id, { silent: true });
        setConflictMessage(null);
        showToast(`Đã cập nhật "${updated.name}"`);
        return updated;
      } catch (err) {
        if (err instanceof ItineraryApiError && err.status === 409) {
          setConflictMessage(err.message);
        }
        throw err;
      }
    },
    [handleRefreshSession, loadTripDetail, selectedTrip, showToast],
  );

  const quickChangeStopStatus = useCallback(
    async (stop: ItineraryStop, nextStatus: StopStatus) => {
      await updateStop(stop, { status: nextStatus });
    },
    [updateStop],
  );

  const deleteStop = useCallback(
    async (stop: ItineraryStop) => {
      const current = sessionRef.current;
      if (!current || !selectedTrip) return;
      try {
        await deleteStopApi(
          current.accessToken,
          selectedTrip.id,
          stop.id,
          stop.version,
          handleRefreshSession,
        );
        setStops((prev) => {
          const next = prev.filter((item) => item.id !== stop.id);
          void saveCachedTripDetail({
            trip: selectedTrip,
            members,
            stops: next,
          });
          return next;
        });
        setConflictMessage(null);
        showToast(`Đã xóa "${stop.name}"`);
      } catch (err) {
        if (err instanceof ItineraryApiError && err.status === 409) {
          setConflictMessage(err.message);
        }
        throw err;
      }
    },
    [handleRefreshSession, members, selectedTrip, showToast],
  );

  const reorderDayStops = useCallback(
    async (day: number, orderedDayStops: ItineraryStop[]) => {
      const current = sessionRef.current;
      if (!current || !selectedTrip) return;

      const previousStops = stops;
      // Optimistic local reorder immediately for smooth UX
      const optimisticDay = orderedDayStops.map((stop, idx) => ({
        ...stop,
        position: idx,
      }));
      const otherDays = previousStops.filter((s) => s.day !== day);
      setStops(sortStops([...otherDays, ...optimisticDay]));

      try {
        const result = await reorderStopsApi(
          current.accessToken,
          selectedTrip.id,
          day,
          orderedDayStops.map((stop, idx) => ({
            stopId: stop.id,
            position: idx,
            baseVersion: stop.version,
          })),
          handleRefreshSession,
        );

        const versionById = new Map(
          result.items.map((item) => [item.id, item]),
        );

        setStops((prev) => {
          const next = sortStops(
            prev.map((item) => {
              const updatedMeta = versionById.get(item.id);
              return updatedMeta
                ? {
                    ...item,
                    position: updatedMeta.position,
                    version: updatedMeta.version,
                  }
                : item;
            }),
          );
          void saveCachedTripDetail({
            trip: selectedTrip,
            members,
            stops: next,
          });
          return next;
        });
        setConflictMessage(null);
        showToast("Đã cập nhật thứ tự lịch trình");
      } catch (err) {
        // Revert optimistic order on failure
        setStops(previousStops);
        if (err instanceof ItineraryApiError && err.status === 409) {
          setConflictMessage(err.message);
          void loadTripDetail(selectedTrip.id, { silent: true });
        } else {
          setBannerError(
            err instanceof Error
              ? err.message
              : "Không thể lưu thứ tự mới. Vui lòng thử lại.",
          );
        }
      }
    },
    [
      handleRefreshSession,
      loadTripDetail,
      members,
      selectedTrip,
      showToast,
      stops,
    ],
  );

  const totalDays = useMemo(() => {
    if (!selectedTrip) return 1;
    return getTripTotalDays(selectedTrip.startDate, selectedTrip.endDate);
  }, [selectedTrip]);

  const currentDayStops = useMemo(
    () =>
      stops
        .filter((stop) => stop.day === activeDay)
        .sort((a, b) => a.position - b.position),
    [stops, activeDay],
  );

  const stopCountByDay = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const stop of stops) {
      counts[stop.day] = (counts[stop.day] ?? 0) + 1;
    }
    return counts;
  }, [stops]);

  const myMember = useMemo(() => {
    if (!session) return null;
    return (
      members.find(
        (m) => m.userId === session.user.id && m.status === "active",
      ) ?? null
    );
  }, [members, session]);

  const isOwner = Boolean(
    myMember?.role === "owner" || selectedTrip?.myRole === "owner",
  );

  return {
    initializing,
    session,
    isOnline,
    realtimeState,
    trips,
    selectedTripId,
    selectedTrip,
    members,
    stops,
    activeDay,
    totalDays,
    currentDayStops,
    stopCountByDay,
    latestInvite,
    myMember,
    isOwner,
    loadingTrips,
    loadingDetail,
    isUsingCache,
    bannerError,
    conflictMessage,
    toast,
    pendingInviteCode,
    setActiveDay,
    setBannerError,
    setConflictMessage,
    clearPendingInviteCode: () => setPendingInviteCode(null),
    startGuestSession,
    updateGuestName,
    signOutGuest,
    loadTrips,
    loadTripDetail,
    selectTrip,
    createTrip,
    updateTrip,
    deleteTrip,
    createInvite,
    revokeInvite,
    joinTripByCode,
    leaveCurrentTrip,
    removeMember,
    transferOwner,
    createStop,
    updateStop,
    quickChangeStopStatus,
    deleteStop,
    reorderDayStops,
  };
}
