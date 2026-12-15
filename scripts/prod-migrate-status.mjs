import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const envFile = path.join(root, ".env.vercel.prod.tmp");
for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!m || process.env[m[1]]) continue;
  let v = m[2].trim();
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    v = v.slice(1, -1);
  }
  if (v === "[SENSITIVE]") continue;
  process.env[m[1]] = v;
}

const require = createRequire(path.join(root, "package.json"));
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const failed = await prisma.$queryRawUnsafe(`
  select migration_name, finished_at, rolled_back_at, started_at, logs
  from "_prisma_migrations"
  where migration_name = '20260923190000_ai_agent_content'
     or finished_at is null
  order by started_at desc
  limit 10
`);
console.log(
  "migrations",
  JSON.stringify(
    failed.map((r) => ({
      name: r.migration_name,
      finished: r.finished_at,
      rolled_back: r.rolled_back_at,
      logs: String(r.logs || "").slice(0, 300),
    })),
    null,
    2
  )
);

const tables = await prisma.$queryRawUnsafe(`
  select to_regclass('public.ai_agent_content_jobs')::text as ai_agent_content_jobs,
         to_regclass('public.attendance_bot_links')::text as attendance_bot_links,
         to_regclass('public.feedback_qr_codes')::text as feedback_qr_codes
`);
console.log("tables", tables);

await prisma.$disconnect();
