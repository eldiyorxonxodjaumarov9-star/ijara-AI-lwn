import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const envPath = path.join(root, ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m || process.env[m[1]]) continue;
    let v = m[2].trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    process.env[m[1]] = v;
  }
}

const require = createRequire(path.join(root, "package.json"));
const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();
const c = await p.feedbackQrCode.count();
const f = await p.cleanlinessFeedback.count();
const photos = await p.cleanlinessFeedbackPhoto.count();
const tokens = await p.feedbackQrCode.findMany({
  select: { codeIndex: true, publicToken: true },
  orderBy: { codeIndex: "asc" },
});
console.log(
  JSON.stringify(
    {
      qr: c,
      feedbacks: f,
      photos,
      first: tokens[0]?.publicToken,
      last: tokens[31]?.publicToken,
      unique: new Set(tokens.map((t) => t.publicToken)).size,
    },
    null,
    2
  )
);
await p.$disconnect();
