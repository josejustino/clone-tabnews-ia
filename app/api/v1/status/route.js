import { pool } from "../../../../lib/database";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { rows } = await pool.query(`
      SELECT
        NOW() AS current_datetime,
        current_setting('server_version') AS version,
        current_setting('max_connections')::int AS max_connections,
        (
          SELECT COUNT(*)::int
          FROM pg_stat_activity
          WHERE datname = current_database()
        ) AS open_connections
    `);
    const [status] = rows;

    return Response.json({
      current_datetime: status.current_datetime.toISOString(),
      database: {
        version: status.version,
        max_connections: status.max_connections,
        open_connections: status.open_connections,
      },
    });
  } catch (error) {
    console.error("Failed to retrieve PostgreSQL status.", error);
    return Response.json(
      { error: "Unable to retrieve PostgreSQL status." },
      { status: 500 },
    );
  }
}
