import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const envFile = path.join(root, ".env.vercel.prod.tmp");
if (!fs.existsSync(envFile)) {
  console.error("Missing .env.vercel.prod.tmp — pull production env first");
  process.exit(1);
}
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

const workspaces = await prisma.workspace.findMany({
  select: { id: true, name: true },
  orderBy: { createdAt: "asc" },
  take: 15,
});
console.log("workspaces", JSON.stringify(workspaces));

const table = await prisma.$queryRawUnsafe(
  "select to_regclass('public.feedback_qr_codes')::text as name"
);
console.log("feedback_qr_codes", table);

try {
  const count = await prisma.feedbackQrCode.count();
  console.log("qr_count", count);
} catch (err) {
  console.log("qr_count_error", err instanceof Error ? err.message.slice(0, 120) : "err");
}

await prisma.$disconnect();
