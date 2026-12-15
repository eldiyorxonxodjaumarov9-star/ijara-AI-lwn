/**
 * Direct dry-run notify without HTTP (bypasses Next route).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const require = createRequire(path.join(root, "package.json"));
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
process.env.IJARA_QR_FEEDBACK_TELEGRAM_ENABLED = "true";
process.env.IJARA_QR_FEEDBACK_TELEGRAM_DRY_RUN = "1";

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const mod = await import(
  pathToFileURL(
    path.join(root, "src/lib/api-server/qr-feedback/telegram-notify.ts")
  ).href
);

const q01 = await prisma.feedbackQrCode.findFirst({ where: { codeIndex: 1 } });
const q32 = await prisma.feedbackQrCode.findFirst({ where: { codeIndex: 32 } });

async function createAndNotify(qr, ratingValue, comment) {
  const ratingMap = {
    1: "VERY_BAD",
    2: "BAD",
    3: "AVERAGE",
    4: "GOOD",
    5: "EXCELLENT",
  };
  const row = await prisma.cleanlinessFeedback.create({
    data: {
      workspaceId: qr.workspaceId,
      qrCodeId: qr.id,
      rating: ratingMap[ratingValue],
      ratingValue,
      comment,
      status: "NEW",
      telegramDelivery: "PENDING",
    },
  });
  const result = await mod.notifyCleanlinessFeedbackTelegram(row.id);
  const again = await mod.notifyCleanlinessFeedbackTelegram(row.id);
  const saved = await prisma.cleanlinessFeedback.findUnique({
    where: { id: row.id },
  });
  return { result, again, saved };
}

const a = await createAndNotify(q01, 5, "Direct dry-run QR01");
const b = await createAndNotify(q32, 2, "Direct dry-run QR32");

console.log(
  JSON.stringify(
    {
      q01: {
        delivery: a.saved.telegramDelivery,
        msg: a.saved.telegramMessageId,
        dupSkip: a.again.skipped,
      },
      q32: {
        delivery: b.saved.telegramDelivery,
        msg: b.saved.telegramMessageId,
        dupSkip: b.again.skipped,
      },
    },
    null,
    2
  )
);

const ok =
  a.saved.telegramDelivery === "SENT" &&
  b.saved.telegramDelivery === "SENT" &&
  a.again.skipped === true &&
  String(a.saved.telegramMessageId).startsWith("dry-run:");
console.log(ok ? "TELEGRAM_DIRECT_DRY_RUN_OK" : "TELEGRAM_DIRECT_DRY_RUN_FAIL");
await prisma.$disconnect();
process.exit(ok ? 0 : 1);
