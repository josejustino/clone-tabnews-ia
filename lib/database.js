import pg from "pg";

const { Pool } = pg;
const globalForPostgres = globalThis;

export const pool =
  globalForPostgres.postgresPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPostgres.postgresPool = pool;
}
