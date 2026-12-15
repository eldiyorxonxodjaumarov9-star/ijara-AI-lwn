import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";

const root = process.cwd();
const envFile = path.join(root, ".env.vercel.prod.tmp");
for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!m) continue;
  let v = m[2].trim();
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    v = v.slice(1, -1);
  }
  if (v === "[SENSITIVE]") continue;
  // Prefer non-pooling for one-shot scripts
  if (m[1] === "DATABASE_URL_UNPOOLED" || m[1] === "POSTGRES_URL_NON_POOLING") {
    process.env.DATABASE_URL = v;
  }
  if (!process.env[m[1]]) process.env[m[1]] = v;
}

const WORKSPACE_ID = "b13616a5-5bb0-440c-bd84-b9ddd934e135";
const require = createRequire(path.join(root, "package.json"));
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

function token() {
  return randomBytes(24).toString("base64url");
}

const existing = await prisma.feedbackQrCode.findMany({
  where: { workspaceId: WORKSPACE_ID },
  select: { codeIndex: true, publicToken: true },
});
const have = new Set(existing.map((e) => e.codeIndex));
const toCreate = [];
for (let i = 1; i <= 32; i += 1) {
  if (have.has(i)) continue;
  toCreate.push({
    workspaceId: WORKSPACE_ID,
    codeIndex: i,
    name: `QR ${String(i).padStart(2, "0")}`,
    publicToken: token(),
    active: true,
  });
}
if (toCreate.length) {
  await prisma.feedbackQrCode.createMany({ data: toCreate });
}

const all = await prisma.feedbackQrCode.findMany({
  where: { workspaceId: WORKSPACE_ID },
  orderBy: { codeIndex: "asc" },
  select: { codeIndex: true, publicToken: true, name: true, active: true },
});
const tokens = new Set(all.map((r) => r.publicToken));
console.log(
  JSON.stringify(
    {
      workspaceId: WORKSPACE_ID,
      count: all.length,
      uniqueTokens: tokens.size,
      sample: all[0]
        ? `https://ijaraai.uz/f/${all[0].publicToken}`
        : null,
      last: all[31]
        ? `https://ijaraai.uz/f/${all[31].publicToken}`
        : null,
      createdNow: toCreate.length,
    },
    null,
    2
  )
);
await prisma.$disconnect();
process.exit(all.length === 32 && tokens.size === 32 ? 0 : 1);
