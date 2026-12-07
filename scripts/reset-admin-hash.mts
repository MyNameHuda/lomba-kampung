// CLI helper to reset admin password hash safely using scrypt.
// Usage:
//   $env:NEW_ADMIN_PASSWORD="your-strong-password"; node --import tsx/esm scripts/reset-admin-hash.mts
import { readFileSync } from "node:fs";
import pg from "pg";
import { hashPassword } from "../server/utils/auth";

const newPassword = (process.env.NEW_ADMIN_PASSWORD || "").trim();
if (!newPassword || newPassword.length < 8) {
  console.error("Set NEW_ADMIN_PASSWORD env var (min 8 chars) before running this script.");
  process.exit(1);
}

const envContent = readFileSync(".env", "utf8");
const urlMatch = envContent.match(/^NUXT_DATABASE_URL=(.+)$/m);
if (!urlMatch) throw new Error("NUXT_DATABASE_URL not in .env");
const url = urlMatch[1].trim();
const isLocal = url.includes("localhost") || url.includes("127.0.0.1");

const pool = new pg.Pool({
  connectionString: url,
  ssl: isLocal ? false : true,
  max: 1,
});

try {
  const newHash = hashPassword(newPassword);
  await pool.query(
    "UPDATE settings SET admin_password_hash = $1, updated_at = EXTRACT(EPOCH FROM NOW())::bigint",
    [newHash]
  );
  console.log("Admin password updated successfully (scrypt hash stored).");
} finally {
  await pool.end();
}
