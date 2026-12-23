import crypto from 'node:crypto';
import type http from 'node:http';
import type { Duplex } from 'node:stream';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const TICKET_TTL_MS = 60_000;
const HEARTBEAT_MS = 25_000;

export interface EntityChangedBroadcast {
  eventId: string;
  tripId: string;
  cursor: string;
  entityType: 'trip' | 'tripMember' | 'itineraryStop' | 'expense';
  entityId: string;
  operation: 'upsert' | 'delete';
  version: number;
  updatedAt: string;
}

interface TicketEntry {
  userId: string;
  expiresAtMs: number;
}

interface ClientConnection {
  id: string;
  socket: Duplex;
  buffer: Buffer;
  userId: string | null;
  subscriptions: Set<string>;
  closed: boolean;
}

function encodeWsFrame(opcode: number, payload: Buffer): Buffer {
  const length = payload.length;
  let header: Buffer;

  if (length < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = length;
  } else if (length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(length), 2);
  }

  return Buffer.concat([header, payload]);
}

function parseWsFrames(
  buffer: Buffer,
): { frames: Array<{ opcode: number; payload: Buffer }>; remaining: Buffer } {
  const frames: Array<{ opcode: number; payload: Buffer }> = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const firstByte = buffer[offset];
    const secondByte = buffer[offset + 1];
    const opcode = firstByte & 0x0f;
    const masked = (secondByte & 0x80) !== 0;
    let payloadLength = secondByte & 0x7f;
    let headerLength = 2;

    if (payloadLength === 126) {
      if (offset + 4 > buffer.length) break;
      payloadLength = buffer.readUInt16BE(offset + 2);
      headerLength = 4;
    } else if (payloadLength === 127) {
      if (offset + 10 > buffer.length) break;
      const bigLen = buffer.readBigUInt64BE(offset + 2);
      if (bigLen > BigInt(1024 * 1024)) {
        // Reject oversized frame (>1MB)
        return { frames: [{ opcode: 0x8, payload: Buffer.alloc(0) }], remaining: Buffer.alloc(0) };
      }
      payloadLength = Number(bigLen);
      headerLength = 10;
    }

    const maskLength = masked ? 4 : 0;
    const totalLength = headerLength + maskLength + payloadLength;
    if (offset + totalLength > buffer.length) break;

    let payload = buffer.subarray(
      offset + headerLength + maskLength,
      offset + totalLength,
    );

    if (masked) {
      const mask = buffer.subarray(
        offset + headerLength,
        offset + headerLength + 4,
      );
      const unmasked = Buffer.alloc(payloadLength);
      for (let i = 0; i < payloadLength; i += 1) {
        unmasked[i] = payload[i] ^ mask[i % 4];
      }
      payload = unmasked;
    } else {
      payload = Buffer.from(payload);
    }

    frames.push({ opcode, payload });
    offset += totalLength;
  }

  return {
    frames,
    remaining: offset > 0 ? Buffer.from(buffer.subarray(offset)) : buffer,
  };
}

export class RealtimeHub {
  private readonly tickets = new Map<string, TicketEntry>();
  private readonly clients = new Set<ClientConnection>();
  private readonly canReadTrip: (userId: string, tripId: string) => Promise<boolean>;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor(canReadTrip: (userId: string, tripId: string) => Promise<boolean>) {
    this.canReadTrip = canReadTrip;
  }

  issueTicket(userId: string): { ticket: string; expiresAt: string } {
    this.pruneExpiredTickets();
    const ticket = crypto.randomBytes(32).toString('base64url');
    const expiresAtMs = Date.now() + TICKET_TTL_MS;
    this.tickets.set(ticket, { userId, expiresAtMs });
    return {
      ticket,
      expiresAt: new Date(expiresAtMs).toISOString(),
    };
  }

  attach(server: http.Server): void {
    server.on('upgrade', (request, socket) => {
      const rawUrl = request.url ?? '';
      const pathname = rawUrl.split('?')[0];

      if (pathname !== '/v1/realtime') {
        socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const key = request.headers['sec-websocket-key'];
      const upgradeHeader = String(request.headers.upgrade ?? '').toLowerCase();
      if (!key || Array.isArray(key) || upgradeHeader !== 'websocket') {
        socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const accept = crypto
        .createHash('sha1')
        .update(`${key}${WS_GUID}`)
        .digest('base64');

      socket.write(
        [
          'HTTP/1.1 101 Switching Protocols',
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Accept: ${accept}`,
          '\r\n',
        ].join('\r\n'),
      );

      const client: ClientConnection = {
        id: crypto.randomUUID(),
        socket,
        buffer: Buffer.alloc(0),
        userId: null,
        subscriptions: new Set(),
        closed: false,
      };
      this.clients.add(client);

      // Require authentication within 10 seconds
      const authTimeout = setTimeout(() => {
        if (!client.userId && !client.closed) {
          this.sendJson(client, {
            type: 'error',
            code: 'AUTH_TIMEOUT',
            message: 'WebSocket authentication timed out.',
          });
          this.closeClient(client);
        }
      }, 10_000);

      socket.on('data', (chunk: Buffer) => {
        if (client.closed) return;
        client.buffer = Buffer.concat([client.buffer, chunk]);
        const { frames, remaining } = parseWsFrames(client.buffer);
        client.buffer = remaining;

        for (const frame of frames) {
          if (frame.opcode === 0x8) {
            this.closeClient(client);
            return;
          }
          if (frame.opcode === 0x9) {
            // Ping -> Pong
            this.sendRaw(client, encodeWsFrame(0xa, frame.payload));
            continue;
          }
          if (frame.opcode === 0x1) {
            const text = frame.payload.toString('utf8');
            void this.handleMessage(client, text, authTimeout);
          }
        }
      });

      const cleanup = () => {
        clearTimeout(authTimeout);
        client.closed = true;
        client.subscriptions.clear();
        this.clients.delete(client);
      };

      socket.on('close', cleanup);
      socket.on('error', cleanup);
    });

    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        if (client.closed) continue;
        this.sendRaw(client, encodeWsFrame(0x9, Buffer.alloc(0)));
        if (client.userId) {
          this.sendJson(client, { type: 'ping', ts: Date.now() });
        }
      }
    }, HEARTBEAT_MS);
  }

  broadcastEntityChanged(event: EntityChangedBroadcast): void {
    const payload = {
      type: 'entity_changed',
      ...event,
    };

    for (const client of this.clients) {
      if (client.closed || !client.userId) continue;
      if (client.subscriptions.has(event.tripId)) {
        this.sendJson(client, payload);
      }
    }
  }

  revokeTripAccess(tripId: string, userId: string): void {
    for (const client of this.clients) {
      if (client.closed || client.userId !== userId) continue;
      if (client.subscriptions.has(tripId)) {
        client.subscriptions.delete(tripId);
        this.sendJson(client, {
          type: 'access_revoked',
          tripId,
          message: 'Quyền truy cập chuyến đi này đã bị thu hồi.',
        });
      }
    }
  }

  close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const client of this.clients) {
      this.closeClient(client);
    }
    this.clients.clear();
    this.tickets.clear();
  }

  private async handleMessage(
    client: ClientConnection,
    rawText: string,
    authTimeout: ReturnType<typeof setTimeout>,
  ): Promise<void> {
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      this.sendJson(client, {
        type: 'error',
        code: 'INVALID_JSON',
        message: 'Message must be valid JSON.',
      });
      return;
    }

    const type = typeof message.type === 'string' ? message.type : '';

    if (type === 'pong') {
      return;
    }

    if (type === 'ping') {
      this.sendJson(client, { type: 'pong', ts: Date.now() });
      return;
    }

    if (type === 'authenticate') {
      const ticket = typeof message.ticket === 'string' ? message.ticket : '';
      const entry = ticket ? this.tickets.get(ticket) : undefined;
      if (ticket) this.tickets.delete(ticket);

      if (!entry || entry.expiresAtMs < Date.now()) {
        this.sendJson(client, {
          type: 'error',
          code: 'INVALID_TICKET',
          message: 'Ticket xác thực không hợp lệ hoặc đã hết hạn.',
        });
        this.closeClient(client);
        return;
      }

      clearTimeout(authTimeout);
      client.userId = entry.userId;
      this.sendJson(client, { type: 'authenticated' });
      return;
    }

    if (!client.userId) {
      this.sendJson(client, {
        type: 'error',
        code: 'UNAUTHENTICATED',
        message: 'Cần xác thực ticket trước khi đăng ký kênh.',
      });
      return;
    }

    if (type === 'subscribe') {
      const tripId = typeof message.tripId === 'string' ? message.tripId : '';
      if (!tripId) {
        this.sendJson(client, {
          type: 'error',
          code: 'INVALID_TRIP_ID',
          message: 'Thiếu tripId để theo dõi.',
        });
        return;
      }

      try {
        const allowed = await this.canReadTrip(client.userId, tripId);
        if (!allowed) {
          this.sendJson(client, {
            type: 'access_revoked',
            tripId,
            message: 'Bạn không có quyền xem chuyến đi này.',
          });
          return;
        }

        client.subscriptions.add(tripId);
        this.sendJson(client, { type: 'subscribed', tripId });
      } catch {
        this.sendJson(client, {
          type: 'error',
          code: 'SUBSCRIBE_FAILED',
          message: 'Không thể kiểm tra quyền truy cập chuyến đi.',
        });
      }
      return;
    }

    if (type === 'unsubscribe') {
      const tripId = typeof message.tripId === 'string' ? message.tripId : '';
      if (tripId) {
        client.subscriptions.delete(tripId);
      }
      this.sendJson(client, { type: 'unsubscribed', tripId });
    }
  }

  private sendJson(client: ClientConnection, data: Record<string, unknown>): void {
    const payload = Buffer.from(JSON.stringify(data), 'utf8');
    this.sendRaw(client, encodeWsFrame(0x1, payload));
  }

  private sendRaw(client: ClientConnection, frame: Buffer): void {
    if (client.closed) return;
    try {
      client.socket.write(frame);
    } catch {
      this.closeClient(client);
    }
  }

  private closeClient(client: ClientConnection): void {
    if (client.closed) return;
    client.closed = true;
    try {
      client.socket.write(encodeWsFrame(0x8, Buffer.alloc(0)));
    } catch {
      // Ignore write error on closing socket
    }
    client.socket.destroy();
    this.clients.delete(client);
  }

  private pruneExpiredTickets(): void {
    const now = Date.now();
    for (const [key, value] of this.tickets.entries()) {
      if (value.expiresAtMs < now) {
        this.tickets.delete(key);
      }
    }
  }
}
