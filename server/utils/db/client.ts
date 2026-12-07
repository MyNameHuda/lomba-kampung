// Supabase Postgres client + thin query helpers.
// Uses node-postgres (pg) with the Transaction pooler URL (port 6543)
// for Vercel serverless compatibility.
//
// Why pg.Pool with max=1:
// - Vercel serverless creates a new function instance per cold start.
//   Each instance gets its own pool. With max=1 we cap concurrent queries
//   per instance to 1, which combined with the Supabase pooler (15 conns
//   for free plan) means we can serve ~15 concurrent instances safely.
// - The pooler queues excess connections at the Postgres side, so bursts
//   don't crash anything — they just queue briefly.
import pg from "pg";

const { Pool, types } = pg;

// pg returns int8 (bigint) for BIGSERIAL / INTEGER columns. The old libSQL
// client returned JS number. Convert bigint to number so all downstream
// code (lastInsertRowid, COUNT(*), juara_rank, etc.) keeps working
// without .toString() casts everywhere.
types.setTypeParser(20, (v: string | null) => (v === null ? null : Number(v))); // int8/bigint
types.setTypeParser(21, (v: string | null) => (v === null ? null : Number(v))); // int2/smallint
types.setTypeParser(23, (v: string | null) => (v === null ? null : Number(v))); // int4/integer

type GlobalWithDb = typeof globalThis & { __pgPool?: pg.Pool };
const globalForDb = globalThis as GlobalWithDb;

function getDbUrl(): string {
  return (process.env.NUXT_DATABASE_URL || "").trim();
}

function makePool(): pg.Pool {
  const url = getDbUrl();
  if (!url) {
    throw new Error(
      "NUXT_DATABASE_URL is not set. " +
        "Set it in .env to your Neon/Postgres pooled connection URL."
    );
  }
  const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
  const pool = new Pool({
    connectionString: url,
    // Neon PgBouncer pooler supports high concurrency; max=4 lets Promise.all()
    // execute truly in parallel per serverless instance without exhausting limits.
    max: 4,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    query_timeout: 8_000,
    allowExitOnIdle: true,
    // Verify server TLS cert on remote Postgres (Neon/Supabase ship valid CA certs).
    ssl: isLocal ? false : true,
  });
  // Prevent unhandled 'error' events from crashing serverless functions when
  // Neon auto-suspend drops idle connections.
  pool.on("error", (err) => {
    console.error("[pg pool error]", err.message);
  });
  return pool;
}

export function getPool(): pg.Pool {
  // In dev, cache the pool across HMR reloads so we don't leak connections.
  // In production (Vercel), module instance lives for the function's lifetime
  // — also fine.
  if (!globalForDb.__pgPool) globalForDb.__pgPool = makePool();
  return globalForDb.__pgPool;
}

export type DbRow = Record<string, unknown>;
export type DbValue = string | number | boolean | null | Date | Buffer | object;

export async function all<T = DbRow>(sql: string, ...args: DbValue[]): Promise<T[]> {
  const result = await getPool().query(sql, args);
  return (result.rows ?? []) as T[];
}

export async function get<T = DbRow>(sql: string, ...args: DbValue[]): Promise<T | undefined> {
  const result = await getPool().query(sql, args);
  return (result.rows?.[0] as T | undefined);
}

export async function run(
  sql: string,
  ...args: DbValue[]
): Promise<{ lastInsertRowid: number; changes: number }> {
  const result = await getPool().query(sql, args);
  return {
    // pg doesn't expose lastInsertRowid the same way libSQL did. For our use
    // case (single-row INSERTs into tables with SERIAL PK), we use the
    // RETURNING clause in the query. If the caller didn't add RETURNING,
    // fall back to rowCount as a sentinel (=0 means caller should use RETURNING).
    lastInsertRowid:
      result.rows && result.rows[0] && typeof (result.rows[0] as DbRow).id === "number"
        ? ((result.rows[0] as DbRow).id as number)
        : 0,
    changes: result.rowCount ?? 0,
  };
}

// Helper for callers that need RETURNING id without changing their call site.
// Usage: const id = await returningId<{id:number}>("INSERT ... RETURNING id", arg1, arg2);
export async function returningId<T extends { id: number }>(
  sql: string,
  ...args: DbValue[]
): Promise<number> {
  const result = await getPool().query<T>(sql, args);
  return Number(result.rows[0]?.id ?? 0);
}

export type TxClient = {
  query: <U = DbRow>(sql: string, ...args: DbValue[]) => Promise<U[]>;
  one: <U = DbRow>(sql: string, ...args: DbValue[]) => Promise<U | undefined>;
  run: (sql: string, ...args: DbValue[]) => Promise<{ lastInsertRowid: number; changes: number }>;
};

export type TxOptions = {
  isolation?: "REPEATABLE READ";
  readOnly?: boolean;
};

// Transaction helper — runs a function inside BEGIN/COMMIT with automatic ROLLBACK.
export async function tx<T>(fn: (q: TxClient) => Promise<T>, opts?: TxOptions): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    const beginParts = ["BEGIN"];
    if (opts?.isolation) beginParts.push(`ISOLATION LEVEL ${opts.isolation}`);
    if (opts?.readOnly) beginParts.push("READ ONLY");
    await client.query(beginParts.join(" "));

    const wrapper: TxClient = {
      query: async <U = DbRow>(sql: string, ...args: DbValue[]): Promise<U[]> => {
        const r = await client.query(sql, args);
        return (r.rows ?? []) as U[];
      },
      one: async <U = DbRow>(sql: string, ...args: DbValue[]): Promise<U | undefined> => {
        const r = await client.query(sql, args);
        return r.rows?.[0] as U | undefined;
      },
      run: async (sql: string, ...args: DbValue[]) => {
        const r = await client.query(sql, args);
        return {
          lastInsertRowid:
            r.rows && r.rows[0] && typeof (r.rows[0] as DbRow).id === "number"
              ? ((r.rows[0] as DbRow).id as number)
              : 0,
          changes: r.rowCount ?? 0,
        };
      },
    };
    const result = await fn(wrapper);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}
