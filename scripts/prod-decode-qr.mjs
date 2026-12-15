import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { PNG } from "pngjs";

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

const require = createRequire(path.join(root, "package.json"));
const QRCode = require("qrcode");
const jsQR = require("jsqr");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const WS = "b13616a5-5bb0-440c-bd84-b9ddd934e135";
const ORIGIN = "https://ijaraai.uz";

const rows = await prisma.feedbackQrCode.findMany({
  where: { workspaceId: WS },
  orderBy: { codeIndex: "asc" },
});
let bad = 0;
for (const row of rows) {
  const expected = `${ORIGIN}/f/${row.publicToken}`;
  const dataUrl = await QRCode.toDataURL(expected, {
    width: 512,
    margin: 2,
    errorCorrectionLevel: "M",
  });
  const buf = Buffer.from(dataUrl.split(",")[1], "base64");
  const png = PNG.sync.read(buf);
  const decoded = jsQR(
    new Uint8ClampedArray(png.data.buffer),
    png.width,
    png.height
  )?.data;
  if (decoded !== expected || decoded.includes("localhost") || decoded.includes("null")) {
    bad += 1;
    console.log("FAIL", row.codeIndex, decoded);
  }
}
console.log(
  JSON.stringify(
    {
      count: rows.length,
      bad,
      sample: rows[0] ? `${ORIGIN}/f/${rows[0].publicToken}` : null,
    },
    null,
    2
  )
);
console.log(bad === 0 && rows.length === 32 ? "PROD_DECODE_OK" : "PROD_DECODE_FAIL");
await prisma.$disconnect();
process.exit(bad === 0 && rows.length === 32 ? 0 : 1);
