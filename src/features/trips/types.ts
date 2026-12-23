import type { StopStatus, Point as StopLocation } from '../../models'
export type { StopStatus, Stop as ItineraryStop, Trip, Member as TripMember } from '../../models'

export interface TripInvite {
  id: string;
  tripId?: string;
  inviteCode: string;
  expiresAt: string;
  maxUses: number;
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
