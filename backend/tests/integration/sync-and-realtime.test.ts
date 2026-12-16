import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createLiveTestServer, type TestContext } from '../helpers/test-server.js';

function nextWsMessage(ws: WebSocket, timeoutMs = 5000): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WebSocket message timeout')), timeoutMs);
    ws.once('message', (data) => {
      clearTimeout(timer);
      resolve(JSON.parse(data.toString('utf8')) as Record<string, unknown>);
    });
  });
}

describe('Offline Sync Queue, Conflict Resolution & Realtime WebSocket', () => {
  let ctx: TestContext & { baseUrl: string; wsUrl: string };

  beforeEach(async () => {
    ctx = await createLiveTestServer();
  });

  afterEach(async () => {
    await ctx.close();
  });

  it('processes offline sync batch with dependsOn, duplicate retry, conflict detection, and pull changes', async () => {
    const deviceId = crypto.randomUUID();
    const user = (
      await request(ctx.app)
        .post('/v1/auth/guest')
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ deviceId, displayName: 'An' })
        .expect(201)
    ).body;

    const tripId = crypto.randomUUID();
    const stopId = crypto.randomUUID();
    const mutTrip = crypto.randomUUID();
    const mutStop = crypto.randomUUID();

    // Offline batch: create Trip, then create Stop depending on Trip creation
    const syncRes = await request(ctx.app)
      .post('/v1/sync')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        deviceId,
        mutations: [
          {
            clientMutationId: mutTrip,
            entityType: 'trip',
            entityId: tripId,
            operation: 'create',
            baseVersion: null,
            dependsOn: [],
            payload: {
              name: 'Phú Quốc Offline',
              startDate: '2026-12-20',
              endDate: '2026-12-22',
              timeZone: 'Asia/Ho_Chi_Minh',
            },
          },
          {
            clientMutationId: mutStop,
            entityType: 'itineraryStop',
            entityId: stopId,
            operation: 'create',
            baseVersion: null,
            dependsOn: [mutTrip],
            payload: {
              tripId,
              day: 1,
              name: 'Chợ đêm Dương Đông',
            },
          },
        ],
      })
      .expect(200);

    expect(syncRes.body.results.map((r: { status: string }) => r.status)).toEqual([
      'applied',
      'applied',
    ]);

    // Retrying the exact same batch returns `duplicate` and does NOT duplicate records
    const retryRes = await request(ctx.app)
      .post('/v1/sync')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        deviceId,
        mutations: [
          {
            clientMutationId: mutTrip,
            entityType: 'trip',
            entityId: tripId,
            operation: 'create',
            baseVersion: null,
            dependsOn: [],
            payload: {
              name: 'Phú Quốc Offline',
              startDate: '2026-12-20',
              endDate: '2026-12-22',
              timeZone: 'Asia/Ho_Chi_Minh',
            },
          },
        ],
      })
      .expect(200);
    expect(retryRes.body.results[0].status).toBe('duplicate');

    // Update stop online to bump version to 2
    await request(ctx.app)
      .patch(`/v1/trips/${tripId}/stops/${stopId}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .set('If-Match', '"1"')
      .send({ name: 'Chợ đêm (Updated Online)' })
      .expect(200);

    // Offline mutation with stale baseVersion=1 triggers conflict, and dependent mutation is rejected
    const mutStale = crypto.randomUUID();
    const mutDependent = crypto.randomUUID();
    const conflictRes = await request(ctx.app)
      .post('/v1/sync')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        deviceId,
        mutations: [
          {
            clientMutationId: mutStale,
            entityType: 'itineraryStop',
            entityId: stopId,
            operation: 'update',
            baseVersion: 1,
            dependsOn: [],
            payload: { tripId, name: 'Offline Stale Edit' },
          },
          {
            clientMutationId: mutDependent,
            entityType: 'itineraryStop',
            entityId: stopId,
            operation: 'delete',
            baseVersion: 2,
            dependsOn: [mutStale],
            payload: { tripId },
          },
        ],
      })
      .expect(200);

    expect(conflictRes.body.results[0].status).toBe('conflict');
    expect(conflictRes.body.results[0].error.code).toBe('VERSION_CONFLICT');
    expect(conflictRes.body.results[0].currentEntity.version).toBe(2);
    expect(conflictRes.body.results[1].status).toBe('rejected');
    expect(conflictRes.body.results[1].error.code).toBe('DEPENDENCY_NOT_APPLIED');

    // Snapshot & incremental pull changes (including delete tombstone)
    const snapshot = await request(ctx.app)
      .get('/v1/sync/snapshot')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    expect(snapshot.body.trips).toHaveLength(1);
    expect(snapshot.body.stops).toHaveLength(1);
    const cursorBeforeDelete = snapshot.body.changesCursor as string;

    await request(ctx.app)
      .delete(`/v1/trips/${tripId}/stops/${stopId}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .set('If-Match', '"2"')
      .expect(204);

    const changes = await request(ctx.app)
      .get(`/v1/sync/changes?cursor=${encodeURIComponent(cursorBeforeDelete)}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    expect(changes.body.changes).toHaveLength(1);
    expect(changes.body.changes[0]).toMatchObject({
      entityType: 'itineraryStop',
      entityId: stopId,
      operation: 'delete',
      version: 3,
    });
  });

  it('delivers realtime entity_changed events over WebSocket and sends access_revoked on removal', async () => {
    const owner = (
      await request(ctx.app)
        .post('/v1/auth/guest')
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ deviceId: crypto.randomUUID(), displayName: 'An' })
        .expect(201)
    ).body;

    const member = (
      await request(ctx.app)
        .post('/v1/auth/guest')
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ deviceId: crypto.randomUUID(), displayName: 'Bình' })
        .expect(201)
    ).body;

    const trip = (
      await request(ctx.app)
        .post('/v1/trips')
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({
          id: crypto.randomUUID(),
          name: 'Realtime Trip',
          startDate: '2026-12-20',
          endDate: '2026-12-21',
          timeZone: 'Asia/Ho_Chi_Minh',
        })
        .expect(201)
    ).body;

    const inv = (
      await request(ctx.app)
        .post(`/v1/trips/${trip.id}/invites`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({})
        .expect(201)
    ).body;

    const memberRecord = (
      await request(ctx.app)
        .post('/v1/invites/accept')
        .set('Authorization', `Bearer ${member.accessToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ inviteCode: inv.inviteCode })
        .expect(201)
    ).body;

    const ticketRes = await request(ctx.app)
      .post('/v1/realtime-ticket')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .expect(201);

    const ws = new WebSocket(ctx.wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    try {
      ws.send(JSON.stringify({ type: 'authenticate', ticket: ticketRes.body.ticket }));
      expect(await nextWsMessage(ws)).toEqual({ type: 'authenticated' });

      ws.send(JSON.stringify({ type: 'subscribe', tripId: trip.id }));
      expect(await nextWsMessage(ws)).toEqual({ type: 'subscribed', tripId: trip.id });

      // Owner creates a stop -> Member receives realtime `entity_changed`
      const eventPromise = nextWsMessage(ws);
      const stopId = crypto.randomUUID();
      await request(ctx.app)
        .post(`/v1/trips/${trip.id}/stops`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ id: stopId, day: 1, name: 'Quảng trường Lâm Viên' })
        .expect(201);

      const event = await eventPromise;
      expect(event).toMatchObject({
        type: 'entity_changed',
        tripId: trip.id,
        entityType: 'itineraryStop',
        entityId: stopId,
        operation: 'upsert',
        version: 1,
      });

      // Owner removes member -> Member receives `access_revoked`
      const revokePromise = nextWsMessage(ws);
      await request(ctx.app)
        .delete(`/v1/trips/${trip.id}/members/${memberRecord.id}`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .expect(204);

      const revokeMsg = await revokePromise;
      expect(revokeMsg).toMatchObject({
        type: 'access_revoked',
        tripId: trip.id,
      });
    } finally {
      ws.close();
    }
  });
});
