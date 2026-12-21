import { pool } from './db.js';
import { ensureSchema } from './schema.js';

async function migrate(): Promise<void> {
  const client = await pool.connect();

  try {
    await ensureSchema(client);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((error: unknown) => {
  console.error('Database migration failed:', error);
  process.exitCode = 1;
});
