import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../helpers/test-server.js';

describe('Itinerary Stops, Atomic Reorder, Expenses & Settlement', () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await createTestContext();
  });

  afterEach(async () => {
    await ctx.close();
  });

  async function setupTripWithTwoMembers() {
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
          name: 'Vũng Tàu 2N1Đ',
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

    return { owner, member, trip, ownerMemberId: trip.ownerMemberId as string, memberIdB: memberRecord.id as string };
  }

  it('creates, validates, and atomically reorders stops with conflict rollback', async () => {
    const { owner, trip } = await setupTripWithTwoMembers();

    // Invalid day (> 2) rejected with 422
    await request(ctx.app)
      .post(`/v1/trips/${trip.id}/stops`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ id: crypto.randomUUID(), day: 5, name: 'Invalid Day' })
      .expect(422);

    const s1 = (
      await request(ctx.app)
        .post(`/v1/trips/${trip.id}/stops`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({
          id: crypto.randomUUID(),
          day: 1,
          name: 'Bãi Sau',
          location: { latitude: 10.335, longitude: 107.092 },
        })
        .expect(201)
    ).body;

    const s2 = (
      await request(ctx.app)
        .post(`/v1/trips/${trip.id}/stops`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({
          id: crypto.randomUUID(),
          day: 1,
          name: 'Hải sản Gành Hào',
          scheduledAt: '2026-12-20T12:00:00+07:00',
        })
        .expect(201)
    ).body;

    expect(s1.position).toBe(0);
    expect(s2.position).toBe(1);

    // Swap positions atomically
    const reordered = await request(ctx.app)
      .post(`/v1/trips/${trip.id}/stops:reorder`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        day: 1,
        items: [
          { stopId: s2.id, position: 0, baseVersion: 1 },
          { stopId: s1.id, position: 1, baseVersion: 1 },
        ],
      })
      .expect(200);

    expect(reordered.body.items).toEqual([
      { id: s2.id, position: 0, version: 2 },
      { id: s1.id, position: 1, version: 2 },
    ]);

    // Stale baseVersion fails with 409 without partial mutation
    await request(ctx.app)
      .post(`/v1/trips/${trip.id}/stops:reorder`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        day: 1,
        items: [
          { stopId: s1.id, position: 0, baseVersion: 1 },
          { stopId: s2.id, position: 1, baseVersion: 2 },
        ],
      })
      .expect(409);

    const listAfter = await request(ctx.app)
      .get(`/v1/trips/${trip.id}/stops?day=1`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(listAfter.body.items.map((x: { id: string }) => x.id)).toEqual([s2.id, s1.id]);
  });

  it('splits VND expenses, enforces creator-only edits, and preserves history after member leaves', async () => {
    const { owner, member, trip, ownerMemberId, memberIdB } = await setupTripWithTwoMembers();

    const exp = (
      await request(ctx.app)
        .post(`/v1/trips/${trip.id}/expenses`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({
          id: crypto.randomUUID(),
          stopId: null,
          title: 'Bánh khọt Gốc Vú Sữa',
          amountVnd: 100001,
          payerMemberId: ownerMemberId,
          split: { mode: 'equal', memberIds: [ownerMemberId, memberIdB] },
          occurredAt: '2026-12-20T09:00:00+07:00',
        })
        .expect(201)
    ).body;

    expect(exp.allocations.reduce((s: number, a: { amountVnd: number }) => s + a.amountVnd, 0)).toBe(100001);

    // Other member cannot edit someone else's expense -> 403
    await request(ctx.app)
      .patch(`/v1/trips/${trip.id}/expenses/${exp.id}`)
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .set('If-Match', '"1"')
      .send({ amountVnd: 200000 })
      .expect(403);

    // Creator edits amount -> allocations recalculated cleanly
    const edited = (
      await request(ctx.app)
        .patch(`/v1/trips/${trip.id}/expenses/${exp.id}`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .set('If-Match', '"1"')
        .send({ amountVnd: 200000 })
        .expect(200)
    ).body;
    expect(edited.version).toBe(2);
    expect(edited.allocations.every((a: { amountVnd: number }) => a.amountVnd === 100000)).toBe(true);

    // Member B leaves the trip
    await request(ctx.app)
      .delete(`/v1/trips/${trip.id}/members/me`)
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .expect(204);

    // Inactive member cannot be added to new expenses -> 422
    await request(ctx.app)
      .post(`/v1/trips/${trip.id}/expenses`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        id: crypto.randomUUID(),
        title: 'Nước mía',
        amountVnd: 40000,
        payerMemberId: ownerMemberId,
        split: { mode: 'equal', memberIds: [ownerMemberId, memberIdB] },
      })
      .expect(422);

    // Settlement STILL includes Member B's historical debt of 100,000 VND!
    const settlement = (
      await request(ctx.app)
        .get(`/v1/trips/${trip.id}/settlement`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .expect(200)
    ).body;

    expect(settlement.currency).toBe('VND');
    expect(settlement.transfers).toHaveLength(1);
    expect(settlement.transfers[0]).toMatchObject({
      fromMemberId: memberIdB,
      toMemberId: ownerMemberId,
      amountVnd: 100000,
    });
  });
});
