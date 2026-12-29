import postgres from 'postgres';

export type Sql = postgres.Sql;

const isLocal = (url: string) => /@(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(url);

/** Create a postgres.js client. `prepare:false` keeps this compatible with Supabase's transaction pooler. */
export function createDb(url: string, options: { max?: number } = {}): Sql {
  return postgres(url, {
    max: options.max ?? 5,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
    ssl: isLocal(url) ? false : 'require',
    onnotice: () => {},
    // jsonb values are sent as real JSON, not strings.
    types: {},
  });
}

const globalForDb = globalThis as unknown as { __roSql?: Sql };

/** Shared server-side connection, reused across hot reloads and warm serverless invocations. */
export function db(): Sql {
  if (!globalForDb.__roSql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not configured.');
    globalForDb.__roSql = createDb(url, { max: Number(process.env.DATABASE_POOL_MAX ?? 3) });
  }
  return globalForDb.__roSql;
}
