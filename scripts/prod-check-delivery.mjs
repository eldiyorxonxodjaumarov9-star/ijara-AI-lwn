import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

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
  if (m[1] === "DATABASE_URL_UNPOOLED" || m[1] === "POSTGRES_URL_NON_POOLING") {
    process.env.DATABASE_URL = v;
  }
  if (!process.env[m[1]]) process.env[m[1]] = v;
}

const id = process.argv[2];
const require = createRequire(path.join(root, "package.json"));
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

for (let i = 0; i < 15; i += 1) {
  const row = await prisma.cleanlinessFeedback.findUnique({
    where: { id },
    select: {
      telegramDelivery: true,
      telegramMessageId: true,
      telegramLastError: true,
      ratingValue: true,
      comment: true,
    },
  });
  console.log("try", i, row);
  if (row && row.telegramDelivery !== "PENDING") {
    await prisma.$disconnect();
    process.exit(row.telegramDelivery === "SENT" ? 0 : 2);
  }
  await new Promise((r) => setTimeout(r, 1000));
}
await prisma.$disconnect();
process.exit(3);
