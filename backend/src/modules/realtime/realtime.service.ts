import crypto from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { DbPool } from '../../db/types.js';
import { generateOpaqueToken, sha256Buffer } from '../../utils/crypto.js';
import { isUuid } from '../../utils/validation.js';
import type { RecordedSyncChange } from '../sync/sync-change.js';

const TICKET_TTL_MS = 60_000;
const HEARTBEAT_INTERVAL_MS = 30_000;

interface ClientState {
  ws: WebSocket;
  userId: string | null;
  subscribedTrips: Set<string>;
  isAlive: boolean;
}

export class RealtimeHub {
  private readonly db: DbPool;
  private wss: WebSocketServer | null = null;
  private readonly clients = new Set<ClientState>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor(db: DbPool) {
    this.db = db;
  }

  async issueTicket(userId: string): Promise<{ ticket: string; expiresAt: string }> {
    const ticket = generateOpaqueToken();
    const ticketHash = sha256Buffer(ticket);
    const expiresAt = new Date(Date.now() + TICKET_TTL_MS);

    await this.db.query(
      `INSERT INTO realtime_tickets (id, user_id, ticket_hash, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [crypto.randomUUID(), userId, ticketHash, expiresAt.toISOString()]
    );

    return { ticket, expiresAt: expiresAt.toISOString() };
  }

  attach(server: HttpServer): void {
    this.wss = new WebSocketServer({ server, path: '/v1/realtime' });

    this.wss.on('connection', (ws) => {
      const state: ClientState = {
        ws,
        userId: null,
        subscribedTrips: new Set(),
        isAlive: true,
      };
      this.clients.add(state);

      // Must authenticate within 10 seconds
      const authTimeout = setTimeout(() => {
        if (!state.userId && ws.readyState === WebSocket.OPEN) {
          this.sendJson(ws, {
            type: 'error',
            code: 'UNAUTHENTICATED',
            message: 'Xác thực WebSocket quá hạn.',
          });
          ws.close(4001, 'Authentication timeout');
        }
      }, 10_000);

      ws.on('pong', () => {
        state.isAlive = true;
      });

      ws.on('message', (raw) => {
        void this.handleMessage(state, raw.toString('utf8'));
      });

      ws.on('close', () => {
        clearTimeout(authTimeout);
        this.clients.delete(state);
      });

      ws.on('error', () => {
        clearTimeout(authTimeout);
        this.clients.delete(state);
      });
    });

    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        if (!client.isAlive) {
          client.ws.terminate();
          this.clients.delete(client);
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
          this.sendJson(client.ws, { type: 'ping' });
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref();
  }

  private async handleMessage(state: ClientState, raw: string): Promise<void> {
    let msg: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Not object');
      }
      msg = parsed as Record<string, unknown>;
    } catch {
      this.sendJson(state.ws, {
        type: 'error',
        code: 'BAD_REQUEST',
        message: 'Tin nhắn WebSocket không phải JSON hợp lệ.',
      });
      return;
    }

    const type = msg.type;
    if (type === 'pong') {
      state.isAlive = true;
      return;
    }

    if (type === 'authenticate') {
      if (state.userId) {
        this.sendJson(state.ws, { type: 'authenticated' });
        return;
      }
      const ticket = typeof msg.ticket === 'string' ? msg.ticket.trim() : '';
      if (!ticket) {
        this.sendJson(state.ws, {
          type: 'error',
          code: 'UNAUTHENTICATED',
          message: 'Thiếu ticket xác thực.',
        });
        state.ws.close(4001, 'Invalid ticket');
        return;
      }

      const ticketHash = sha256Buffer(ticket);
      const consumed = await this.db.query<{ user_id: string }>(
        `UPDATE realtime_tickets
         SET used_at = now()
         WHERE ticket_hash = $1
           AND used_at IS NULL
           AND expires_at > now()
         RETURNING user_id`,
        [ticketHash]
      );

      if (consumed.rows.length === 0) {
        this.sendJson(state.ws, {
          type: 'error',
          code: 'UNAUTHENTICATED',
          message: 'Ticket không hợp lệ hoặc đã hết hạn.',
        });
        state.ws.close(4001, 'Invalid ticket');
        return;
      }

      state.userId = consumed.rows[0].user_id;
      this.sendJson(state.ws, { type: 'authenticated' });
      return;
    }

    if (!state.userId) {
      this.sendJson(state.ws, {
        type: 'error',
        code: 'UNAUTHENTICATED',
        message: 'Cần xác thực ticket trước khi đăng ký nhận sự kiện.',
      });
      return;
    }

    if (type === 'subscribe') {
      const tripId = typeof msg.tripId === 'string' ? msg.tripId.toLowerCase() : '';
      if (!isUuid(tripId)) {
        this.sendJson(state.ws, {
          type: 'error',
          code: 'BAD_REQUEST',
          message: 'tripId không hợp lệ.',
        });
        return;
      }

      const memberCheck = await this.db.query<{ id: string }>(
        `SELECT tm.id
         FROM trip_members tm
         JOIN trips t ON t.id = tm.trip_id
         WHERE tm.trip_id = $1
           AND tm.user_id = $2
           AND tm.status = 'active'
           AND t.archived_at IS NULL
         LIMIT 1`,
        [tripId, state.userId]
      );

      if (memberCheck.rows.length === 0) {
        this.sendJson(state.ws, {
          type: 'error',
          code: 'FORBIDDEN',
          tripId,
          message: 'Bạn không có quyền theo dõi chuyến đi này.',
        });
        return;
      }

      state.subscribedTrips.add(tripId);
      this.sendJson(state.ws, { type: 'subscribed', tripId });
      return;
    }

    if (type === 'unsubscribe') {
      const tripId = typeof msg.tripId === 'string' ? msg.tripId.toLowerCase() : '';
      state.subscribedTrips.delete(tripId);
      this.sendJson(state.ws, { type: 'unsubscribed', tripId });
      return;
    }

    this.sendJson(state.ws, {
      type: 'error',
      code: 'BAD_REQUEST',
      message: 'Loại thông điệp WebSocket không được hỗ trợ.',
    });
  }

  publishChange(change: RecordedSyncChange): void {
    const event = {
      type: 'entity_changed',
      eventId: crypto.randomUUID(),
      tripId: change.tripId,
      cursor: change.cursor,
      entityType: change.entityType,
      entityId: change.entityId,
      operation: change.operation,
      version: change.version,
      updatedAt: change.updatedAt,
    };

    for (const client of this.clients) {
      if (
        client.userId &&
        client.subscribedTrips.has(change.tripId) &&
        client.ws.readyState === WebSocket.OPEN
      ) {
        this.sendJson(client.ws, event);
      }
    }
  }

  revokeTripAccess(tripId: string, userId: string): void {
    for (const client of this.clients) {
      if (
        client.userId === userId &&
        client.subscribedTrips.has(tripId) &&
        client.ws.readyState === WebSocket.OPEN
      ) {
        client.subscribedTrips.delete(tripId);
        this.sendJson(client.ws, {
          type: 'access_revoked',
          tripId,
          message: 'Quyền truy cập chuyến đi đã bị thu hồi.',
        });
      }
    }
  }

  private sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const client of this.clients) {
      client.ws.close(1001, 'Server shutting down');
    }
    this.clients.clear();
    if (this.wss) {
      await new Promise<void>((resolve) => this.wss?.close(() => resolve()));
      this.wss = null;
    }
  }
}
