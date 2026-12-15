/**
 * Build .env.local for safe localhost use from .env.local.production-backup.
 * Points DB at embedded local Postgres; disables Telegram/cron outbound.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const backup = path.join(root, ".env.local.production-backup");
const infoPath = path.join(root, ".data", "local-pg.json");
const outPath = path.join(root, ".env.local");

if (!fs.existsSync(backup)) {
  console.error("Missing .env.local.production-backup");
  process.exit(1);
}
if (!fs.existsSync(infoPath)) {
  console.error("Missing .data/local-pg.json — start local PG first");
  process.exit(1);
}

const info = JSON.parse(fs.readFileSync(infoPath, "utf8"));
const localUrl = info.databaseUrl;
const lines = fs.readFileSync(backup, "utf8").split(/\r?\n/);

const stripOrReplace = new Set([
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "POSTGRES_PRISMA_URL",
  "POSTGRES_URL",
  "POSTGRES_URL_NON_POOLING",
  "POSTGRES_URL_NO_SSL",
  "POSTGRES_HOST",
  "POSTGRES_USER",
  "POSTGRES_PASSWORD",
  "POSTGRES_DATABASE",
  "PGHOST",
  "PGHOST_UNPOOLED",
  "PGUSER",
  "PGPASSWORD",
  "PGDATABASE",
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_WEBHOOK_SECRET",
  "NEXT_PUBLIC_APP_URL",
  "CRON_SECRET",
  "VERCEL",
  "VERCEL_ENV",
  "VERCEL_URL",
  "VERCEL_OIDC_TOKEN",
  "NEON_AUTH_BASE_URL",
  "NEON_PROJECT_ID",
  "VITE_NEON_AUTH_URL",
]);

const out = [
  "# AUTO-GENERATED for LOCAL DEVELOPMENT — do not point at Neon production",
  `# Source backup: .env.local.production-backup`,
  `# Local DB: embedded-postgres ${localUrl.replace(/:[^:@/]+@/, ":***@")}`,
  "",
];

for (const line of lines) {
  if (!line || line.trim().startsWith("#")) {
    out.push(line);
    continue;
  }
  const eq = line.indexOf("=");
  if (eq < 0) {
    out.push(line);
    continue;
  }
  const key = line.slice(0, eq);
  if (stripOrReplace.has(key)) continue;
  out.push(line);
}

out.push("");
out.push("# ---- Local development overrides ----");
out.push(`DATABASE_URL="${localUrl}"`);
out.push(`DATABASE_URL_UNPOOLED="${localUrl}"`);
out.push(`POSTGRES_PRISMA_URL="${localUrl}"`);
out.push(`POSTGRES_URL="${localUrl}"`);
out.push(`POSTGRES_URL_NON_POOLING="${localUrl}"`);
out.push('NEXT_PUBLIC_APP_URL="http://localhost:3000"');
out.push('NEXT_PUBLIC_API_URL="/api"');
out.push('TELEGRAM_BOT_TOKEN=""');
out.push('TELEGRAM_WEBHOOK_SECRET=""');
out.push('SMS_PROVIDER_ENABLED="false"');
out.push('INSTAGRAM_ENABLED="false"');
out.push('AI_EMPLOYEES_ENABLED="false"');
out.push("# Cron disabled locally (empty secret rejects cron routes that require it)");
out.push('CRON_SECRET=""');
out.push("");
out.push("# ---- Attendance bot (independent; fill token locally, never commit) ----");
out.push('IJARA_ATTENDANCE_ENABLED="false"');
out.push('IJARA_ATTENDANCE_BOT_TOKEN=""');
out.push('IJARA_ATTENDANCE_GROUP_ID=""');
out.push('IJARA_ATTENDANCE_WEBHOOK_SECRET=""');

fs.writeFileSync(outPath, out.join("\n") + "\n", "utf8");
console.log("Wrote", outPath);
console.log("DATABASE_URL -> local embedded postgres (not Neon)");
