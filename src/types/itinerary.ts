export type MemberRole = "owner" | "member";
export type MemberStatus = "active" | "inactive";

export type StopStatus = "planned" | "in_progress" | "completed" | "skipped";

export interface GuestUser {
  id: string;
  displayName: string;
  isGuest: boolean;
  createdAt?: string;
}

export interface GuestSession {
  deviceId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  refreshExpiresAt: string;
  user: GuestUser;
}

export interface Trip {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  timeZone: string;
  ownerMemberId: string;
  version: number;
  createdAt?: string;
  updatedAt?: string;
  myRole?: MemberRole;
  memberCount?: number;
}

export interface TripMember {
  id: string;
  tripId: string;
  userId: string;
  displayName: string;
  role: MemberRole;
  status: MemberStatus;
  joinedAt: string;
  leftAt: string | null;
  version: number;
}

export interface TripInvite {
  id: string;
  tripId?: string;
  inviteCode: string;
  expiresAt: string;
  maxUses: number;
}

export interface StopLocation {
  latitude: number;
  longitude: number;
}

export interface ItineraryStop {
  id: string;
  tripId: string;
  day: number;
  position: number;
  name: string;
  note: string;
  scheduledAt: string | null;
  location: StopLocation | null;
  status: StopStatus;
  version: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TripInput {
  name: string;
  startDate: string;
  endDate: string;
  timeZone: string;
}

export interface StopFormInput {
  name: string;
  note: string;
  day: number;
  timeText: string; // HH:mm or empty
  latitudeText: string;
  longitudeText: string;
  status: StopStatus;
}

export interface NormalizedStopPayload {
  name: string;
  note: string;
  day: number;
  scheduledAt: string | null;
  location: StopLocation | null;
  status: StopStatus;
}

export interface ApiFieldError {
  code: string;
  message: string;
}

export type ApiFieldErrors = Record<string, ApiFieldError>;

export interface ApiErrorPayload {
  code: string;
  message: string;
  fields?: ApiFieldErrors;
  requestId?: string;
  currentVersion?: number | null;
  currentEntity?: unknown;
}

export interface RealtimeEntityChangedEvent {
  type: "entity_changed";
  eventId: string;
  tripId: string;
  cursor: string;
  entityType: "trip" | "tripMember" | "itineraryStop" | "expense";
  entityId: string;
  operation: "upsert" | "delete";
  version: number;
  updatedAt: string;
}

export interface RealtimeAccessRevokedEvent {
  type: "access_revoked";
  tripId: string;
  message?: string;
}

export type RealtimeConnectionState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting";
