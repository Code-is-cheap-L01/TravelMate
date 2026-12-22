import crypto from 'node:crypto';
import { loadConfig } from '../config.js';
import { runMigrations } from '../db/migrate.js';
import { PgDatabase } from '../db/pg-pool.js';
import { PgliteDatabase } from '../db/pglite-pool.js';
import { AuthService } from '../modules/auth/auth.service.js';
import { ExpenseService } from '../modules/expense/expense.service.js';
import { RealtimeHub } from '../modules/realtime/realtime.service.js';
import { StopService } from '../modules/stop/stop.service.js';
import { TripService } from '../modules/trip/trip.service.js';

/**
 * Seeds a realistic QA/grading dataset (3 guest users, 1 Đà Lạt trip, stops, expenses, and invite).
 * Never run against a production database with real user data.
 */
async function main(): Promise<void> {
  const config = loadConfig();
  if (config.nodeEnv === 'production' && !config.enableTestSeed) {
    throw new Error('Refusing to seed production database unless ENABLE_TEST_SEED=true.');
  }
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is required to run seed.');
  }

  const db = config.databaseUrl.startsWith('pglite://')
    ? await PgliteDatabase.create()
    : new PgDatabase(config.databaseUrl);

  try {
    await runMigrations(db);

    const realtime = new RealtimeHub(db);
    const authService = new AuthService(db);
    const tripService = new TripService(db, realtime);
    const stopService = new StopService(db, tripService, realtime);
    const expenseService = new ExpenseService(db, tripService, realtime);

    const ownerSession = await authService.createGuestSession({
      deviceId: '11111111-1111-4111-8111-111111111111',
      displayName: 'An (Trưởng đoàn QA)',
    });
    const memberBSession = await authService.createGuestSession({
      deviceId: '22222222-2222-4222-8222-222222222222',
      displayName: 'Bình (Thành viên QA)',
    });
    const memberCSession = await authService.createGuestSession({
      deviceId: '33333333-3333-4333-8333-333333333333',
      displayName: 'Chi (Thành viên QA)',
    });

    const trip = await tripService.createTrip(ownerSession.user.id, {
      id: crypto.randomUUID(),
      name: 'Đà Lạt Cuối Tuần (QA Sample)',
      startDate: '2026-12-20',
      endDate: '2026-12-22',
      timeZone: 'Asia/Ho_Chi_Minh',
    });

    const invB = await tripService.createInvite(ownerSession.user.id, trip.id);
    const memberB = await tripService.acceptInvite(memberBSession.user.id, {
      inviteCode: invB.inviteCode,
    });

    const invC = await tripService.createInvite(ownerSession.user.id, trip.id);
    const memberC = await tripService.acceptInvite(memberCSession.user.id, {
      inviteCode: invC.inviteCode,
    });

    // Extra open invite for a grader/tester to join directly
    const openInvite = await tripService.createInvite(ownerSession.user.id, trip.id);

    const stop1 = await stopService.createStop(ownerSession.user.id, trip.id, {
      id: crypto.randomUUID(),
      day: 1,
      name: 'Hồ Xuân Hương',
      note: 'Tập trung lúc 8h30 sáng, gửi xe cổng chính',
      scheduledAt: '2026-12-20T08:30:00+07:00',
      location: { latitude: 11.9416, longitude: 108.4383 },
      status: 'completed',
    });

    const stop2 = await stopService.createStop(ownerSession.user.id, trip.id, {
      id: crypto.randomUUID(),
      day: 1,
      name: 'Lẩu gà lá é Tao Ngộ',
      note: 'Ăn trưa cả nhóm',
      scheduledAt: '2026-12-20T12:00:00+07:00',
      location: { latitude: 11.9389, longitude: 108.4425 },
      status: 'in_progress',
    });

    const allMemberIds = [trip.ownerMemberId, memberB.member.id, memberC.member.id];

    await expenseService.createExpense(ownerSession.user.id, trip.id, {
      id: crypto.randomUUID(),
      stopId: stop1.id,
      title: 'Cà phê sáng ven hồ',
      amountVnd: 150000,
      payerMemberId: trip.ownerMemberId,
      split: { mode: 'equal', memberIds: allMemberIds },
      occurredAt: '2026-12-20T09:00:00+07:00',
    });

    await expenseService.createExpense(memberBSession.user.id, trip.id, {
      id: crypto.randomUUID(),
      stopId: stop2.id,
      title: 'Lẩu gà lá é trưa',
      amountVnd: 400000,
      payerMemberId: memberB.member.id,
      split: { mode: 'equal', memberIds: allMemberIds },
      occurredAt: '2026-12-20T13:15:00+07:00',
    });

    console.info('=== TravelMate QA Seed Created ===');
    console.info(
      JSON.stringify(
        {
          tripId: trip.id,
          openInviteCode: openInvite.inviteCode,
          owner: {
            userId: ownerSession.user.id,
            displayName: ownerSession.user.displayName,
            accessToken: ownerSession.accessToken,
            refreshToken: ownerSession.refreshToken,
          },
          memberB: {
            userId: memberBSession.user.id,
            displayName: memberBSession.user.displayName,
            accessToken: memberBSession.accessToken,
          },
          memberC: {
            userId: memberCSession.user.id,
            displayName: memberCSession.user.displayName,
            accessToken: memberCSession.accessToken,
          },
        },
        null,
        2
      )
    );
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
