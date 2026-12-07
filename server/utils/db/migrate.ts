// Apply schema.sql to Postgres without seeding.
// Run with: npm run db:push
// Idempotent: safe on fresh or existing databases.
import path from "node:path";
import fs from "node:fs";
import pg from "pg";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadDotEnvIfMissing() {
  if (process.env.NUXT_DATABASE_URL) return;
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

function readSchema(): string {
  const schemaPath = path.join(__dirname, "schema.sql");
  return fs.readFileSync(schemaPath, "utf8");
}

async function main() {
  loadDotEnvIfMissing();
  const url = (process.env.NUXT_DATABASE_URL || "").trim();
  if (!url) {
    console.error("NUXT_DATABASE_URL is required");
    process.exit(1);
  }
  if (!url.startsWith("postgres")) {
    console.error(`Expected postgres:// or postgresql:// URL, got: ${url.slice(0, 30)}...`);
    process.exit(1);
  }

  console.log(`→ Connecting to: ${url.replace(/:[^:@]+@/, ":***@")}`);
  const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
  const pool = new pg.Pool({
    connectionString: url,
    ssl: isLocal ? false : true,
    max: 1,
  });

  try {
    const schema = readSchema();
    const client = await pool.connect();
    try {
      await client.query(schema);
      console.log("✓ Schema, foreign keys, atomic nomor_counter, and indexes applied");
    } finally {
      client.release();
    }
  } catch (e) {
    console.error("Migrate failed:", e);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
