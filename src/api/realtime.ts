import type {
  RealtimeAccessRevokedEvent,
  RealtimeConnectionState,
  RealtimeEntityChangedEvent,
} from "../features/trips/types";


export interface RealtimeClientCallbacks {
  getTicket: () => Promise<string>;
  onConnectionStateChange: (state: RealtimeConnectionState) => void;
  onEntityChanged: (event: RealtimeEntityChangedEvent) => void;
  onAccessRevoked: (event: RealtimeAccessRevokedEvent) => void;
}

function buildRealtimeWsUrl(apiBaseUrl: string): string {
  const normalized = apiBaseUrl.replace(/\/+$/, "");
  if (normalized.startsWith("https://")) {
    return `${normalized.replace(/^https:\/\//, "wss://")}/realtime`;
  }
  return `${normalized.replace(/^http:\/\//, "ws://")}/realtime`;
}

export class TripRealtimeClient {
  private ws: WebSocket | null = null;
  private tripId: string | null = null;
  private disposed = false;
  private authenticated = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private seenEventIds = new Set<string>();
  private readonly callbacks: RealtimeClientCallbacks;

  constructor(private readonly baseUrl: string, callbacks: RealtimeClientCallbacks) {
    this.callbacks = callbacks;
  }

  connect(tripId: string): void {
    this.disposed = false;
    const prevTripId = this.tripId;
    this.tripId = tripId;

    if (
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      this.authenticated
    ) {
      if (prevTripId && prevTripId !== tripId) {
        this.send({ type: "unsubscribe", tripId: prevTripId });
      }
      this.send({ type: "subscribe", tripId });
      return;
    }

    this.clearReconnectTimer();
    void this.openSocket();
  }

  disconnect(): void {
    this.disposed = true;
    this.tripId = null;
    this.authenticated = false;
    this.clearReconnectTimer();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.callbacks.onConnectionStateChange("disconnected");
  }

  private async openSocket(): Promise<void> {
    if (this.disposed || !this.tripId) return;

    this.callbacks.onConnectionStateChange(
      this.reconnectAttempt > 0 ? "reconnecting" : "connecting",
    );

    let ticket: string;
    try {
      ticket = await this.callbacks.getTicket();
    } catch {
      this.scheduleReconnect();
      return;
    }

    if (this.disposed || !this.tripId) return;

    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }

    this.authenticated = false;
    const wsUrl = buildRealtimeWsUrl(this.baseUrl);
    let socket: WebSocket;
    try {
      socket = new WebSocket(wsUrl);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = socket;

    socket.onopen = () => {
      if (this.disposed || this.ws !== socket) return;
      this.send({ type: "authenticate", ticket });
    };

    socket.onmessage = (event) => {
      if (this.disposed || this.ws !== socket) return;
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(data.type ?? "");
      if (type === "ping") {
        this.send({ type: "pong" });
        return;
      }

      if (type === "authenticated") {
        this.authenticated = true;
        this.reconnectAttempt = 0;
        if (this.tripId) {
          this.send({ type: "subscribe", tripId: this.tripId });
        }
        return;
      }

      if (type === "subscribed") {
        this.callbacks.onConnectionStateChange("connected");
        return;
      }

      if (type === "entity_changed") {
        const changed = data as unknown as RealtimeEntityChangedEvent;
        if (changed.eventId) {
          if (this.seenEventIds.has(changed.eventId)) return;
          this.seenEventIds.add(changed.eventId);
          if (this.seenEventIds.size > 200) {
            const first = this.seenEventIds.values().next().value;
            if (first) this.seenEventIds.delete(first);
          }
        }
        this.callbacks.onEntityChanged(changed);
        return;
      }

      if (type === "access_revoked") {
        this.callbacks.onAccessRevoked(
          data as unknown as RealtimeAccessRevokedEvent,
        );
      }
    };

    socket.onerror = () => {
      // Handled by onclose reconnect
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.ws = null;
      this.authenticated = false;
      if (!this.disposed && this.tripId) {
        this.scheduleReconnect();
      } else {
        this.callbacks.onConnectionStateChange("disconnected");
      }
    };
  }

  private scheduleReconnect(): void {
    if (this.disposed || !this.tripId) return;
    this.clearReconnectTimer();
    this.reconnectAttempt += 1;
    const baseDelay = Math.min(30_000, 1000 * Math.pow(2, this.reconnectAttempt - 1));
    const jitter = Math.floor(Math.random() * 600);
    this.callbacks.onConnectionStateChange("reconnecting");

    this.reconnectTimer = setTimeout(() => {
      void this.openSocket();
    }, baseDelay + jitter);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors
    }
  }
}
