import express from 'express';
import { pool } from './demo/db.js';

const app = express();
const port = Number(process.env.PORT ?? 3001);
const demoEnabled =
  process.env.NODE_ENV !== 'production' &&
  process.env.ENABLE_DEMO_ENDPOINT !== 'false';

app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

app.get('/health', async (_request, response) => {
  try {
    await pool.query('SELECT 1');
    response.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error('Health check could not reach PostgreSQL:', error);
    response.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

app.get('/v1/demo/trip', async (_request, response) => {
  if (!demoEnabled) {
    response.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  try {
    const tripResult = await pool.query(
      `SELECT id, name, start_date AS "startDate", end_date AS "endDate",
              time_zone AS "timeZone", owner_member_id AS "ownerMemberId",
              version
       FROM trips
       WHERE id = $1 AND archived_at IS NULL`,
      ['20000000-0000-4000-8000-000000000001'],
    );

    if (!tripResult.rowCount) {
      response.status(404).json({ error: 'DEMO_TRIP_NOT_SEEDED' });
      return;
    }

    const [membersResult, stopsResult, expensesResult] = await Promise.all([
      pool.query(
        `SELECT tm.id, u.display_name AS "displayName",
                (tm.id = $2) AS "isOwner"
         FROM trip_members tm
         JOIN users u ON u.id = tm.user_id
         WHERE tm.trip_id = $1 AND tm.status = 'active'
         ORDER BY tm.id`,
        [tripResult.rows[0].id, tripResult.rows[0].ownerMemberId],
      ),
      pool.query(
        `SELECT id, name, day_number AS "dayNumber", position,
                scheduled_at AS "scheduledAt", status, latitude, longitude
         FROM itinerary_stops
         WHERE trip_id = $1 AND deleted_at IS NULL
         ORDER BY day_number, position`,
        [tripResult.rows[0].id],
      ),
      pool.query(
        `SELECT e.id, e.title, e.amount_vnd AS "amountVnd",
                e.payer_member_id AS "payerMemberId",
                e.occurred_at AS "occurredAt",
                COALESCE(
                  json_agg(json_build_object(
                    'memberId', ea.member_id,
                    'amountVnd', ea.amount_vnd
                  ) ORDER BY ea.member_id)
                    FILTER (WHERE ea.member_id IS NOT NULL),
                  '[]'::json
                ) AS allocations
         FROM expenses e
         LEFT JOIN expense_allocations ea ON ea.expense_id = e.id
         WHERE e.trip_id = $1 AND e.deleted_at IS NULL
         GROUP BY e.id
         ORDER BY e.occurred_at DESC`,
        [tripResult.rows[0].id],
      ),
    ]);

    const expenses = expensesResult.rows.map((expense) => ({
      ...expense,
      amountVnd: Number(expense.amountVnd),
      allocations: expense.allocations.map((allocation: { amountVnd: string | number }) => ({
        ...allocation,
        amountVnd: Number(allocation.amountVnd),
      })),
    }));

    response.json({
      trip: tripResult.rows[0],
      members: membersResult.rows,
      stops: stopsResult.rows,
      expenses,
    });
  } catch (error) {
    console.error('Could not load demo trip:', error);
    response.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
  }
});

app.listen(port, '0.0.0.0', () => {
  console.log(`TravelMate API listening on http://0.0.0.0:${port}`);
  console.log(`Development demo endpoint: ${demoEnabled ? 'enabled' : 'disabled'}`);
});

async function shutdown(): Promise<void> {
  await pool.end();
  process.exit(0);
}

process.once('SIGINT', () => void shutdown());
process.once('SIGTERM', () => void shutdown());
