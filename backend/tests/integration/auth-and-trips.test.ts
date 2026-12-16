import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../helpers/test-server.js';

describe('Auth, Idempotency, Trips, Invites & RBAC', () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await createTestContext();
  });

  afterEach(async () => {
    await ctx.close();
  });

  async function createGuest(displayName: string) {
    const res = await request(ctx.app)
      .post('/v1/auth/guest')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ deviceId: crypto.randomUUID(), displayName })
      .expect(201);
    return res.body as {
      accessToken: string;
      refreshToken: string;
      user: { id: string; displayName: string; isGuest: boolean };
    };
  }

  it('supports idempotent guest signup, payload mismatch 409, token rotation, and reuse revocation', async () => {
    const idemKey = crypto.randomUUID();
    const deviceId = crypto.randomUUID();

    const first = await request(ctx.app)
      .post('/v1/auth/guest')
      .set('Idempotency-Key', idemKey)
      .send({ deviceId, displayName: 'An' })
      .expect(201);

    // Retry with same key & payload returns exact cached response
    const replay = await request(ctx.app)
      .post('/v1/auth/guest')
      .set('Idempotency-Key', idemKey)
      .send({ deviceId, displayName: 'An' })
      .expect(201);
    expect(replay.body.accessToken).toBe(first.body.accessToken);
    expect(replay.body.user.id).toBe(first.body.user.id);

    // Same key with different payload -> 409 IDEMPOTENCY_KEY_REUSED
    const mismatch = await request(ctx.app)
      .post('/v1/auth/guest')
      .set('Idempotency-Key', idemKey)
      .send({ deviceId, displayName: 'Bình' })
      .expect(409);
    expect(mismatch.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    // GET /me & PATCH /me
    await request(ctx.app)
      .get('/v1/me')
      .set('Authorization', `Bearer ${first.body.accessToken}`)
      .expect(200);

    const patchDisallowed = await request(ctx.app)
      .patch('/v1/me')
      .set('Authorization', `Bearer ${first.body.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ displayName: 'An Mới', role: 'admin' })
      .expect(422);
    expect(patchDisallowed.body.error.code).toBe('VALIDATION_ERROR');

    // Refresh token rotation + idempotent retry
    const refreshKey = crypto.randomUUID();
    const rotated = await request(ctx.app)
      .post('/v1/auth/refresh')
      .set('Idempotency-Key', refreshKey)
      .send({ refreshToken: first.body.refreshToken })
      .expect(200);
    expect(rotated.body.accessToken).not.toBe(first.body.accessToken);

    const rotatedReplay = await request(ctx.app)
      .post('/v1/auth/refresh')
      .set('Idempotency-Key', refreshKey)
      .send({ refreshToken: first.body.refreshToken })
      .expect(200);
    expect(rotatedReplay.body.accessToken).toBe(rotated.body.accessToken);

    // Reusing old refresh token with a NEW idempotency key revokes entire family
    const reuse = await request(ctx.app)
      .post('/v1/auth/refresh')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ refreshToken: first.body.refreshToken })
      .expect(401);
    expect(reuse.body.error.code).toBe('REFRESH_TOKEN_REUSE');

    // Even the rotated access token is now revoked
    await request(ctx.app)
      .get('/v1/me')
      .set('Authorization', `Bearer ${rotated.body.accessToken}`)
      .expect(401);
  });

  it('enforces trip access control, version conflicts, invite lifecycle, and atomic owner transfer', async () => {
    const owner = await createGuest('An');
    const member = await createGuest('Bình');
    const outsider = await createGuest('Người Lạ');

    const tripId = crypto.randomUUID();
    const created = await request(ctx.app)
      .post('/v1/trips')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        id: tripId,
        name: 'Đà Lạt cuối tuần',
        startDate: '2026-12-20',
        endDate: '2026-12-22',
        timeZone: 'Asia/Ho_Chi_Minh',
      })
      .expect(201);
    expect(created.headers.etag).toBe('"1"');

    // Outsider cannot read or modify trip
    await request(ctx.app)
      .get(`/v1/trips/${tripId}`)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .expect(404);

    // Missing If-Match -> 428
    await request(ctx.app)
      .patch(`/v1/trips/${tripId}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ name: 'Updated' })
      .expect(428);

    // Valid update bumps version to 2
    const updated = await request(ctx.app)
      .patch(`/v1/trips/${tripId}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .set('If-Match', '"1"')
      .send({ name: 'Đà Lạt 3N2Đ' })
      .expect(200);
    expect(updated.body.version).toBe(2);

    // Stale version -> 409 VERSION_CONFLICT
    const stale = await request(ctx.app)
      .patch(`/v1/trips/${tripId}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .set('If-Match', '"1"')
      .send({ name: 'Stale write' })
      .expect(409);
    expect(stale.body.error.code).toBe('VERSION_CONFLICT');
    expect(stale.body.error.currentVersion).toBe(2);

    // Invite creation & acceptance
    const inv = await request(ctx.app)
      .post(`/v1/trips/${tripId}/invites`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({})
      .expect(201);

    const accepted = await request(ctx.app)
      .post('/v1/invites/accept')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ inviteCode: inv.body.inviteCode })
      .expect(201);
    expect(accepted.body.role).toBe('member');

    // Outsider reusing already-used invite -> 409 INVITE_ALREADY_USED
    const reuseInvite = await request(ctx.app)
      .post('/v1/invites/accept')
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ inviteCode: inv.body.inviteCode })
      .expect(409);
    expect(reuseInvite.body.error.code).toBe('INVITE_ALREADY_USED');

    // Non-owner cannot edit trip metadata
    await request(ctx.app)
      .patch(`/v1/trips/${tripId}`)
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .set('If-Match', '"2"')
      .send({ name: 'Hack' })
      .expect(403);

    // Owner cannot leave without transferring ownership
    const ownerLeaveFail = await request(ctx.app)
      .delete(`/v1/trips/${tripId}/members/me`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .expect(409);
    expect(ownerLeaveFail.body.error.code).toBe('OWNER_TRANSFER_REQUIRED');

    // Transfer ownership to member, then original owner leaves cleanly
    const transferred = await request(ctx.app)
      .patch(`/v1/trips/${tripId}/owner`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .set('If-Match', '"2"')
      .send({ newOwnerMemberId: accepted.body.id })
      .expect(200);
    expect(transferred.body.ownerMemberId).toBe(accepted.body.id);

    await request(ctx.app)
      .delete(`/v1/trips/${tripId}/members/me`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .expect(204);

    // Former owner can no longer access trip
    await request(ctx.app)
      .get(`/v1/trips/${tripId}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(404);
  });
});
