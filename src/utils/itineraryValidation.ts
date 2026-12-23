import type {
  NormalizedStopPayload,
  StopFormInput,
  StopStatus,
  TripInput,
} from "../types/itinerary";

export const DEEP_LINK_SCHEME = "travelmate";
export const DEFAULT_TIME_ZONE = "Asia/Ho_Chi_Minh";

export const STOP_STATUS_OPTIONS: Array<{
  value: StopStatus;
  label: string;
}> = [
  { value: "planned", label: "Sắp tới" },
  { value: "in_progress", label: "Đang đi" },
  { value: "completed", label: "Đã xong" },
  { value: "skipped", label: "Bỏ qua" },
];

export const COMMON_TIME_ZONES = [
  "Asia/Ho_Chi_Minh",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Seoul",
  "UTC",
];

export function generateUuidV4(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    const v = ch === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim(),
  );
}

export function isValidDateOnly(dateText: string): boolean {
  const trimmed = dateText.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function isValidIanaTimeZone(timeZone: string): boolean {
  const tz = timeZone.trim();
  if (!tz) return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return COMMON_TIME_ZONES.includes(tz);
  }
}

export function getTripTotalDays(startDate: string, endDate: string): number {
  if (!isValidDateOnly(startDate) || !isValidDateOnly(endDate)) return 1;
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  if (endUtc < startUtc) return 1;
  return Math.floor((endUtc - startUtc) / 86_400_000) + 1;
}

export function getDateForTripDay(startDate: string, dayNumber: number): string {
  if (!isValidDateOnly(startDate)) return "";
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const target = new Date(Date.UTC(sy, sm - 1, sd + Math.max(0, dayNumber - 1)));
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, "0");
  const d = String(target.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatShortDate(dateOnly: string): string {
  if (!isValidDateOnly(dateOnly)) return dateOnly;
  const [, month, day] = dateOnly.split("-");
  return `${day}/${month}`;
}

export function formatFullDate(dateOnly: string): string {
  if (!isValidDateOnly(dateOnly)) return dateOnly;
  const [year, month, day] = dateOnly.split("-");
  return `${day}/${month}/${year}`;
}

export function formatTripDateRange(startDate: string, endDate: string): string {
  if (!isValidDateOnly(startDate) || !isValidDateOnly(endDate)) {
    return `${startDate} — ${endDate}`;
  }
  const [sy] = startDate.split("-");
  const [ey] = endDate.split("-");
  if (sy === ey) {
    return `${formatShortDate(startDate)} – ${formatFullDate(endDate)}`;
  }
  return `${formatFullDate(startDate)} – ${formatFullDate(endDate)}`;
}

export function getVietnameseWeekday(dateOnly: string): string {
  if (!isValidDateOnly(dateOnly)) return "";
  const [y, m, d] = dateOnly.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const names = [
    "Chủ Nhật",
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
    "Thứ Bảy",
  ];
  return names[dow] ?? "";
}

export type TripPhase = "upcoming" | "ongoing" | "past";

export function getTripPhase(startDate: string, endDate: string): TripPhase {
  const today = getTodayDateOnly();
  if (isValidDateOnly(endDate) && endDate < today) return "past";
  if (
    isValidDateOnly(startDate) &&
    isValidDateOnly(endDate) &&
    startDate <= today &&
    today <= endDate
  ) {
    return "ongoing";
  }
  return "upcoming";
}

export function getTripPhaseLabel(phase: TripPhase): string {
  if (phase === "ongoing") return "Đang diễn ra";
  if (phase === "past") return "Đã kết thúc";
  return "Sắp diễn ra";
}

export function getTodayDateOnly(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysToDateOnly(dateOnly: string, days: number): string {
  if (!isValidDateOnly(dateOnly)) return getTodayDateOnly();
  const [y, m, d] = dateOnly.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  const ny = next.getUTCFullYear();
  const nm = String(next.getUTCMonth() + 1).padStart(2, "0");
  const nd = String(next.getUTCDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

export function getTimeZoneOffsetString(timeZone: string): string {
  const offsets: Record<string, string> = {
    "Asia/Ho_Chi_Minh": "+07:00",
    "Asia/Bangkok": "+07:00",
    "Asia/Singapore": "+08:00",
    "Asia/Tokyo": "+09:00",
    "Asia/Seoul": "+09:00",
    UTC: "+00:00",
  };
  return offsets[timeZone] ?? "+07:00";
}

export function extractTimeHHmm(
  scheduledAt: string | null | undefined,
  timeZone = DEFAULT_TIME_ZONE,
): string {
  if (!scheduledAt) return "";
  const date = new Date(scheduledAt);
  if (Number.isNaN(date.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone,
    }).formatToParts(date);
    const hh = parts.find((p) => p.type === "hour")?.value ?? "";
    const mm = parts.find((p) => p.type === "minute")?.value ?? "";
    if (hh && mm) return `${hh}:${mm}`;
  } catch {
    // Fallback below
  }
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function validateDisplayName(rawName: string): {
  valid: boolean;
  value: string;
  error?: string;
} {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return {
      valid: false,
      value: "",
      error: "Vui lòng nhập tên hiển thị của bạn.",
    };
  }
  if (trimmed.length > 40) {
    return {
      valid: false,
      value: trimmed,
      error: "Tên hiển thị tối đa 40 ký tự.",
    };
  }
  return { valid: true, value: trimmed };
}

export function validateTripInput(input: TripInput): {
  valid: boolean;
  errors: Partial<Record<keyof TripInput, string>>;
  normalized?: TripInput;
} {
  const errors: Partial<Record<keyof TripInput, string>> = {};
  const name = input.name.trim();
  const startDate = input.startDate.trim();
  const endDate = input.endDate.trim();
  const timeZone = input.timeZone.trim() || DEFAULT_TIME_ZONE;

  if (!name) {
    errors.name = "Vui lòng nhập tên chuyến đi.";
  } else if (name.length > 80) {
    errors.name = "Tên chuyến đi tối đa 80 ký tự.";
  }

  const startOk = isValidDateOnly(startDate);
  const endOk = isValidDateOnly(endDate);

  if (!startOk) {
    errors.startDate = "Ngày bắt đầu phải có dạng YYYY-MM-DD hợp lệ.";
  }
  if (!endOk) {
    errors.endDate = "Ngày kết thúc phải có dạng YYYY-MM-DD hợp lệ.";
  }
  if (startOk && endOk && startDate > endDate) {
    errors.endDate = "Ngày kết thúc không được sớm hơn ngày bắt đầu.";
  } else if (startOk && endOk && getTripTotalDays(startDate, endDate) > 60) {
    errors.endDate = "Chuyến đi tối đa 60 ngày.";
  }

  if (!isValidIanaTimeZone(timeZone)) {
    errors.timeZone = "Múi giờ IANA không hợp lệ (ví dụ: Asia/Ho_Chi_Minh).";
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    normalized: { name, startDate, endDate, timeZone },
  };
}

export function validateStopInput(
  input: StopFormInput,
  tripStartDate: string,
  totalDays: number,
  timeZone = DEFAULT_TIME_ZONE,
): {
  valid: boolean;
  errors: Partial<Record<keyof StopFormInput, string>>;
  normalized?: NormalizedStopPayload;
} {
  const errors: Partial<Record<keyof StopFormInput, string>> = {};

  const name = input.name.trim();
  if (!name) {
    errors.name = "Vui lòng nhập tên địa điểm hoặc hoạt động.";
  } else if (name.length > 120) {
    errors.name = "Tên địa điểm tối đa 120 ký tự.";
  }

  const note = input.note.trim();
  if (note.length > 2000) {
    errors.note = "Ghi chú tối đa 2.000 ký tự.";
  }

  const day = Number(input.day);
  if (!Number.isInteger(day) || day < 1 || day > Math.max(1, totalDays)) {
    errors.day = `Ngày phải nằm trong khoảng từ Ngày 1 đến Ngày ${Math.max(1, totalDays)}.`;
  }

  let scheduledAt: string | null = null;
  const timeText = input.timeText.trim();
  if (timeText) {
    const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeText);
    if (!timeMatch) {
      errors.timeText = "Giờ dự kiến phải theo định dạng HH:mm (00:00–23:59).";
    } else if (!errors.day && isValidDateOnly(tripStartDate)) {
      const dateForDay = getDateForTripDay(tripStartDate, day);
      const offset = getTimeZoneOffsetString(timeZone);
      scheduledAt = `${dateForDay}T${timeMatch[1]}:${timeMatch[2]}:00${offset}`;
    }
  }

  const latRaw = input.latitudeText.trim().replace(",", ".");
  const lngRaw = input.longitudeText.trim().replace(",", ".");
  let location: { latitude: number; longitude: number } | null = null;

  if (latRaw || lngRaw) {
    if (!latRaw) {
      errors.latitudeText = "Vui lòng nhập đủ vĩ độ (latitude) đi kèm kinh độ.";
    }
    if (!lngRaw) {
      errors.longitudeText = "Vui lòng nhập đủ kinh độ (longitude) đi kèm vĩ độ.";
    }
    if (latRaw && lngRaw) {
      const lat = Number(latRaw);
      const lng = Number(lngRaw);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        errors.latitudeText = "Vĩ độ phải là số trong khoảng -90 đến 90.";
      }
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        errors.longitudeText = "Kinh độ phải là số trong khoảng -180 đến 180.";
      }
      if (!errors.latitudeText && !errors.longitudeText) {
        location = {
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
        };
      }
    }
  }

  const validStatuses: StopStatus[] = [
    "planned",
    "in_progress",
    "completed",
    "skipped",
  ];
  const status: StopStatus = validStatuses.includes(input.status)
    ? input.status
    : "planned";

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    normalized: {
      name,
      note,
      day,
      scheduledAt,
      location,
      status,
    },
  };
}

export function buildInviteDeepLink(inviteCode: string): string {
  const cleanCode = inviteCode.trim();
  return `${DEEP_LINK_SCHEME}://join?code=${encodeURIComponent(cleanCode)}`;
}

export function extractInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";

  const queryMatch = /[?&](?:code|inviteCode)=([^&\s#]+)/i.exec(trimmed);
  if (queryMatch?.[1]) {
    try {
      return decodeURIComponent(queryMatch[1]).trim();
    } catch {
      return queryMatch[1].trim();
    }
  }

  const pathMatch = /(?:travelmate:\/\/join\/|\/join\/)([A-Za-z0-9_-]+)/i.exec(
    trimmed,
  );
  if (pathMatch?.[1]) {
    return pathMatch[1].trim();
  }

  return trimmed;
}

export function validateInviteCodeInput(rawInput: string): {
  valid: boolean;
  code: string;
  error?: string;
} {
  const code = extractInviteCode(rawInput);
  if (!code) {
    return {
      valid: false,
      code: "",
      error: "Vui lòng nhập mã mời hoặc dán đường dẫn lời mời.",
    };
  }
  if (code.length < 6 || code.length > 128 || /\s/.test(code)) {
    return {
      valid: false,
      code,
      error: "Mã mời không hợp lệ. Vui lòng kiểm tra lại.",
    };
  }
  return { valid: true, code };
}

export function moveStopInList<T>(
  list: T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length
  ) {
    return [...list];
  }
  const copy = [...list];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function sortStopsChronologically<
  T extends { position: number; scheduledAt: string | null },
>(stops: T[]): T[] {
  return [...stops]
    .sort((a, b) => {
      const aTime = a.scheduledAt ? new Date(a.scheduledAt).getTime() : null;
      const bTime = b.scheduledAt ? new Date(b.scheduledAt).getTime() : null;
      const aValid = aTime !== null && !Number.isNaN(aTime);
      const bValid = bTime !== null && !Number.isNaN(bTime);
      if (aValid && bValid) {
        if (aTime !== bTime) return aTime - bTime;
        return a.position - b.position;
      }
      if (aValid) return -1;
      if (bValid) return 1;
      return a.position - b.position;
    })
    .map((item, idx) => ({ ...item, position: idx }));
}

export function findTimeConflictStop<
  T extends { id: string; day: number; scheduledAt: string | null },
>(
  stops: T[],
  day: number,
  timeHHmm: string,
  timeZone = DEFAULT_TIME_ZONE,
  excludeStopId?: string,
): T | null {
  const cleanTime = timeHHmm.trim();
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(cleanTime)) {
    return null;
  }
  return (
    stops.find((s) => {
      if (excludeStopId && s.id === excludeStopId) return false;
      if (s.day !== day) return false;
      return extractTimeHHmm(s.scheduledAt, timeZone) === cleanTime;
    }) ?? null
  );
}
