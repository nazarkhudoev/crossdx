// Creates an invitation for the first CrossDx admin and prints the link.
// Usage: npm run staff:invite-admin -- you@example.com "Your Name"
import { createHash, randomBytes } from "node:crypto";
import pg from "pg";

const [email, ...nameParts] = process.argv.slice(2);
const name = nameParts.join(" ").trim();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
  console.error('Usage: npm run staff:invite-admin -- you@example.com "Your Name"');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const normalised = email.trim().toLowerCase();
  const existing = await client.query('select 1 from "user" where email = $1', [normalised]);
  if (existing.rowCount) throw new Error("Someone with this email already has an account");
  await client.query("update staff_invitation set revoked_at = now() where email = $1 and accepted_at is null and revoked_at is null", [normalised]);
  const token = randomBytes(32).toString("base64url");
  await client.query(
    "insert into staff_invitation (email, name, role, token_hash, expires_at) values ($1, $2, 'admin', $3, now() + interval '7 days')",
    [normalised, name, createHash("sha256").update(token).digest("hex")],
  );
  const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  console.log(`\nAdmin invitation for ${name} <${normalised}>. Open this link within 7 days to set a password:\n\n  ${base}/staff/invite/${token}\n`);
} catch (error) {
  console.error(String(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  await client.end();
}
