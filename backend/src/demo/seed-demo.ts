import { pool } from './db.js';
import { ensureSchema } from './schema.js';

const users = [
  ['10000000-0000-4000-8000-000000000001', 'An'],
  ['10000000-0000-4000-8000-000000000002', 'Bình'],
  ['10000000-0000-4000-8000-000000000003', 'Chi'],
];

const tripId = '20000000-0000-4000-8000-000000000001';
const memberIds = [
  '30000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000002',
  '30000000-0000-4000-8000-000000000003',
];

async function seed(): Promise<void> {
  const client = await pool.connect();

  try {
    await ensureSchema(client);
    await client.query('BEGIN');

    for (const [id, displayName] of users) {
      await client.query(
        `INSERT INTO users (id, display_name, is_guest)
         VALUES ($1, $2, true)
         ON CONFLICT (id) DO UPDATE
         SET display_name = EXCLUDED.display_name`,
        [id, displayName],
      );
    }

    await client.query(
      `INSERT INTO trips (
         id, name, start_date, end_date, time_zone, owner_member_id, version
       )
       VALUES ($1, 'Đà Lạt cuối tuần', '2026-12-20', '2026-12-22',
               'Asia/Ho_Chi_Minh', $2, 1)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         start_date = EXCLUDED.start_date,
         end_date = EXCLUDED.end_date,
         time_zone = EXCLUDED.time_zone,
         owner_member_id = EXCLUDED.owner_member_id`,
      [tripId, memberIds[0]],
    );

    for (let index = 0; index < users.length; index += 1) {
      await client.query(
        `INSERT INTO trip_members (id, trip_id, user_id, status)
         VALUES ($1, $2, $3, 'active')
         ON CONFLICT (id) DO UPDATE SET
           trip_id = EXCLUDED.trip_id,
           user_id = EXCLUDED.user_id,
           status = 'active',
           left_at = NULL`,
        [memberIds[index], tripId, users[index][0]],
      );
    }

    const stops = [
      ['40000000-0000-4000-8000-000000000001', 1, 0, 'Hồ Xuân Hương', '2026-12-20T08:30:00+07:00', 11.9432, 108.4583],
      ['40000000-0000-4000-8000-000000000002', 1, 1, 'Quảng trường Lâm Viên', '2026-12-20T10:00:00+07:00', 11.9417, 108.4383],
      ['40000000-0000-4000-8000-000000000003', 2, 0, 'Thung lũng Tình Yêu', '2026-12-21T09:00:00+07:00', 11.9814, 108.4486],
    ] as const;

    for (const [id, day, position, name, scheduledAt, latitude, longitude] of stops) {
      await client.query(
        `INSERT INTO itinerary_stops (
           id, trip_id, created_by_member_id, day_number, position, name,
           scheduled_at, latitude, longitude
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET
           day_number = EXCLUDED.day_number,
           position = EXCLUDED.position,
           name = EXCLUDED.name,
           scheduled_at = EXCLUDED.scheduled_at,
           latitude = EXCLUDED.latitude,
           longitude = EXCLUDED.longitude,
           deleted_at = NULL`,
        [id, tripId, memberIds[0], day, position, name, scheduledAt, latitude, longitude],
      );
    }

    const expenses = [
      ['50000000-0000-4000-8000-000000000001', 'Cà phê sáng', 120000, memberIds[0], '2026-12-20T08:00:00+07:00'],
      ['50000000-0000-4000-8000-000000000002', 'Taxi về khách sạn', 180000, memberIds[1], '2026-12-20T11:30:00+07:00'],
    ] as const;

    for (const [id, title, amount, payerMemberId, occurredAt] of expenses) {
      await client.query(
        `INSERT INTO expenses (
           id, trip_id, created_by_member_id, payer_member_id, title,
           amount_vnd, occurred_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           amount_vnd = EXCLUDED.amount_vnd,
           payer_member_id = EXCLUDED.payer_member_id,
           occurred_at = EXCLUDED.occurred_at,
           deleted_at = NULL`,
        [id, tripId, memberIds[0], payerMemberId, title, amount, occurredAt],
      );

      await client.query('DELETE FROM expense_allocations WHERE expense_id = $1', [id]);
      for (const memberId of memberIds) {
        await client.query(
          `INSERT INTO expense_allocations (trip_id, expense_id, member_id, amount_vnd)
           VALUES ($1, $2, $3, $4)`,
          [tripId, id, memberId, amount / memberIds.length],
        );
      }
    }

    await client.query('COMMIT');
    console.log('Demo trip seeded: Đà Lạt cuối tuần (3 members, 3 stops, 2 expenses).');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((error: unknown) => {
  console.error('Demo seed failed:', error);
  process.exitCode = 1;
});
