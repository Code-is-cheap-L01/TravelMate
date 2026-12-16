import type { DbClient, DbPool, QueryResult } from './types.js';

// Dynamically loaded so production builds with pg don't require pglite at runtime
export class PgliteDatabase implements DbPool {
  private db: {
    query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[]; affectedRows?: number }>;
    exec: (sql: string) => Promise<unknown>;
    transaction: <T>(fn: (tx: {
      query: <R>(sql: string, params?: unknown[]) => Promise<{ rows: R[]; affectedRows?: number }>;
    }) => Promise<T>) => Promise<T>;
    close: () => Promise<void>;
  };

  private constructor(db: PgliteDatabase['db']) {
    this.db = db;
  }

  static async create(dataDir?: string): Promise<PgliteDatabase> {
    const { PGlite } = await import('@electric-sql/pglite');
    const instance = dataDir ? new PGlite(dataDir) : new PGlite();
    await instance.waitReady;
    return new PgliteDatabase(instance as unknown as PgliteDatabase['db']);
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<QueryResult<T>> {
    const res = await this.db.query<T>(sql, params);
    return {
      rows: res.rows,
      rowCount: res.affectedRows ?? res.rows.length,
    };
  }

  async withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      const wrapped: DbClient = {
        query: async <R = Record<string, unknown>>(sql: string, params: unknown[] = []) => {
          const res = await tx.query<R>(sql, params);
          return {
            rows: res.rows,
            rowCount: res.affectedRows ?? res.rows.length,
          };
        },
      };
      return fn(wrapped);
    });
  }

  async execSql(sql: string): Promise<void> {
    await this.db.exec(sql);
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}
