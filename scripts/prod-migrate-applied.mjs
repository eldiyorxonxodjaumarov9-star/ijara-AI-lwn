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

const rows = await prisma.$queryRawUnsafe(`
  select migration_name, finished_at is not null as applied, rolled_back_at is not null as rolled
  from "_prisma_migrations"
  where migration_name like '%attendance%'
     or migration_name like '%ai_agent%'
     or migration_name like '%qr%'
     or migration_name like '%202611%'
     or migration_name like '%20260923%'
  order by migration_name
`);
console.log(JSON.stringify(rows, null, 2));

const pending = await prisma.$queryRawUnsafe(`
  select migration_name
  from "_prisma_migrations"
  where finished_at is null and rolled_back_at is null
`);
console.log("blocking", pending);

await prisma.$disconnect();
