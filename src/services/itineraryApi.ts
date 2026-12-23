import type {
  ApiErrorPayload,
  ApiFieldErrors,
  GuestSession,
  GuestUser,
  ItineraryStop,
  NormalizedStopPayload,
  Trip,
  TripInput,
  TripInvite,
  TripMember,
} from "../types/itinerary";
import { generateUuidV4 } from "../utils/itineraryValidation";
import { apiBaseUrl } from "./api";

export class ItineraryApiError extends Error {
  status: number;
  code: string;
  fields: ApiFieldErrors;
  currentVersion: number | null;
  currentEntity?: unknown;
  isNetworkError: boolean;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    fields?: ApiFieldErrors;
    currentVersion?: number | null;
    currentEntity?: unknown;
    isNetworkError?: boolean;
  }) {
    super(options.message);
    this.name = "ItineraryApiError";
    this.status = options.status;
    this.code = options.code;
    this.fields = options.fields ?? {};
    this.currentVersion = options.currentVersion ?? null;
    this.currentEntity = options.currentEntity;
    this.isNetworkError = Boolean(options.isNetworkError);
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  accessToken?: string;
  ifMatchVersion?: number;
  idempotencyKey?: string;
  onRefreshSession?: () => Promise<string | null>;
}

async function requestJson<T>(
  path: string,
  options: RequestOptions = {},
  allowRetryAuth = true,
): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Request-Id": generateUuidV4(),
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }
  if (options.ifMatchVersion !== undefined) {
    headers["If-Match"] = `"${options.ifMatchVersion}"`;
  }
  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  } else if (method !== "GET") {
    headers["Idempotency-Key"] = generateUuidV4();
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/v1${path}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ItineraryApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message: `Không thể kết nối đến máy chủ (${apiBaseUrl}). Kiểm tra Wi-Fi hoặc backend đang chạy.`,
      isNetworkError: true,
    });
  }

  if (
    response.status === 401 &&
    allowRetryAuth &&
    options.onRefreshSession
  ) {
    const newToken = await options.onRefreshSession();
    if (newToken) {
      return requestJson<T>(
        path,
        {
          ...options,
          accessToken: newToken,
          idempotencyKey: headers["Idempotency-Key"],
        },
        false,
      );
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const rawJson = (await response.json().catch(() => null)) as
    | { error?: ApiErrorPayload }
    | T
    | null;

  if (!response.ok) {
    const errPayload =
      rawJson && typeof rawJson === "object" && "error" in rawJson
        ? (rawJson as { error?: ApiErrorPayload }).error
        : undefined;

    throw new ItineraryApiError({
      status: response.status,
      code: errPayload?.code ?? `HTTP_${response.status}`,
      message:
        errPayload?.message ??
        `Máy chủ trả về lỗi HTTP ${response.status}. Vui lòng thử lại.`,
      fields: errPayload?.fields ?? {},
      currentVersion: errPayload?.currentVersion ?? null,
      currentEntity: errPayload?.currentEntity,
    });
  }

  return rawJson as T;
}

export async function createGuestSessionApi(
  deviceId: string,
  displayName: string,
): Promise<GuestSession> {
  const data = await requestJson<{
    accessToken: string;
    refreshToken: string;
    expiresAt: string;
    refreshExpiresAt: string;
    user: GuestUser;
  }>("/auth/guest", {
    method: "POST",
    body: { deviceId, displayName },
  });

  return {
    deviceId,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    expiresAt: data.expiresAt,
    refreshExpiresAt: data.refreshExpiresAt,
    user: data.user,
  };
}

export async function refreshGuestSessionApi(
  refreshToken: string,
): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  refreshExpiresAt: string;
}> {
  return requestJson("/auth/refresh", {
    method: "POST",
    body: { refreshToken },
  });
}

export async function updateMeApi(
  accessToken: string,
  displayName: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<GuestUser> {
  return requestJson<GuestUser>("/me", {
    method: "PATCH",
    accessToken,
    body: { displayName },
    onRefreshSession,
  });
}

export async function listTripsApi(
  accessToken: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<Trip[]> {
  const data = await requestJson<{ items: Trip[] }>("/trips", {
    method: "GET",
    accessToken,
    onRefreshSession,
  });
  return data.items ?? [];
}

export async function getTripApi(
  accessToken: string,
  tripId: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<Trip> {
  return requestJson<Trip>(`/trips/${tripId}`, {
    method: "GET",
    accessToken,
    onRefreshSession,
  });
}

export async function createTripApi(
  accessToken: string,
  input: TripInput & { id?: string },
  onRefreshSession?: () => Promise<string | null>,
): Promise<Trip> {
  return requestJson<Trip>("/trips", {
    method: "POST",
    accessToken,
    body: {
      id: input.id ?? generateUuidV4(),
      name: input.name,
      startDate: input.startDate,
      endDate: input.endDate,
      timeZone: input.timeZone,
    },
    onRefreshSession,
  });
}

export async function updateTripApi(
  accessToken: string,
  tripId: string,
  version: number,
  input: Partial<TripInput>,
  onRefreshSession?: () => Promise<string | null>,
): Promise<Trip> {
  return requestJson<Trip>(`/trips/${tripId}`, {
    method: "PATCH",
    accessToken,
    ifMatchVersion: version,
    body: input,
    onRefreshSession,
  });
}

export async function deleteTripApi(
  accessToken: string,
  tripId: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<void> {
  await requestJson<void>(`/trips/${tripId}`, {
    method: "DELETE",
    accessToken,
    onRefreshSession,
  });
}

export async function transferTripOwnerApi(
  accessToken: string,
  tripId: string,
  tripVersion: number,
  newOwnerMemberId: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<Trip> {
  return requestJson<Trip>(`/trips/${tripId}/owner`, {
    method: "PATCH",
    accessToken,
    ifMatchVersion: tripVersion,
    body: { newOwnerMemberId },
    onRefreshSession,
  });
}

export async function listTripMembersApi(
  accessToken: string,
  tripId: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<TripMember[]> {
  const data = await requestJson<{ items: TripMember[] }>(
    `/trips/${tripId}/members`,
    {
      method: "GET",
      accessToken,
      onRefreshSession,
    },
  );
  return data.items ?? [];
}

export async function createTripInviteApi(
  accessToken: string,
  tripId: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<TripInvite> {
  return requestJson<TripInvite>(`/trips/${tripId}/invites`, {
    method: "POST",
    accessToken,
    body: {},
    onRefreshSession,
  });
}

export async function revokeTripInviteApi(
  accessToken: string,
  tripId: string,
  inviteId: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<void> {
  await requestJson<void>(`/trips/${tripId}/invites/${inviteId}`, {
    method: "DELETE",
    accessToken,
    onRefreshSession,
  });
}

export async function acceptTripInviteApi(
  accessToken: string,
  inviteCode: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<TripMember> {
  return requestJson<TripMember>("/invites/accept", {
    method: "POST",
    accessToken,
    body: { inviteCode },
    onRefreshSession,
  });
}

export async function leaveTripApi(
  accessToken: string,
  tripId: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<void> {
  await requestJson<void>(`/trips/${tripId}/members/me`, {
    method: "DELETE",
    accessToken,
    onRefreshSession,
  });
}

export async function removeTripMemberApi(
  accessToken: string,
  tripId: string,
  memberId: string,
  memberVersion: number,
  onRefreshSession?: () => Promise<string | null>,
): Promise<void> {
  await requestJson<void>(`/trips/${tripId}/members/${memberId}`, {
    method: "DELETE",
    accessToken,
    ifMatchVersion: memberVersion,
    onRefreshSession,
  });
}

export async function listStopsApi(
  accessToken: string,
  tripId: string,
  day?: number,
  onRefreshSession?: () => Promise<string | null>,
): Promise<ItineraryStop[]> {
  const query = day !== undefined ? `?day=${day}` : "";
  const data = await requestJson<{ items: ItineraryStop[] }>(
    `/trips/${tripId}/stops${query}`,
    {
      method: "GET",
      accessToken,
      onRefreshSession,
    },
  );
  return data.items ?? [];
}

export async function createStopApi(
  accessToken: string,
  tripId: string,
  payload: NormalizedStopPayload & { id?: string },
  onRefreshSession?: () => Promise<string | null>,
): Promise<ItineraryStop> {
  return requestJson<ItineraryStop>(`/trips/${tripId}/stops`, {
    method: "POST",
    accessToken,
    body: {
      id: payload.id ?? generateUuidV4(),
      day: payload.day,
      name: payload.name,
      note: payload.note,
      scheduledAt: payload.scheduledAt,
      location: payload.location,
      status: payload.status,
    },
    onRefreshSession,
  });
}

export async function updateStopApi(
  accessToken: string,
  tripId: string,
  stopId: string,
  version: number,
  payload: Partial<NormalizedStopPayload>,
  onRefreshSession?: () => Promise<string | null>,
): Promise<ItineraryStop> {
  return requestJson<ItineraryStop>(`/trips/${tripId}/stops/${stopId}`, {
    method: "PATCH",
    accessToken,
    ifMatchVersion: version,
    body: payload,
    onRefreshSession,
  });
}

export async function deleteStopApi(
  accessToken: string,
  tripId: string,
  stopId: string,
  version: number,
  onRefreshSession?: () => Promise<string | null>,
): Promise<void> {
  await requestJson<void>(`/trips/${tripId}/stops/${stopId}`, {
    method: "DELETE",
    accessToken,
    ifMatchVersion: version,
    onRefreshSession,
  });
}

export async function reorderStopsApi(
  accessToken: string,
  tripId: string,
  day: number,
  items: Array<{ stopId: string; position: number; baseVersion: number }>,
  onRefreshSession?: () => Promise<string | null>,
): Promise<{ day: number; items: Array<{ id: string; position: number; version: number }> }> {
  return requestJson(`/trips/${tripId}/stops:reorder`, {
    method: "POST",
    accessToken,
    body: { day, items },
    onRefreshSession,
  });
}

export async function createRealtimeTicketApi(
  accessToken: string,
  onRefreshSession?: () => Promise<string | null>,
): Promise<{ ticket: string; expiresAt: string }> {
  return requestJson("/realtime-ticket", {
    method: "POST",
    accessToken,
    body: {},
    onRefreshSession,
  });
}
