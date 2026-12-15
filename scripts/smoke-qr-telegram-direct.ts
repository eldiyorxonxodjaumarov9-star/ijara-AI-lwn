import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { notifyCleanlinessFeedbackTelegram } from "../src/lib/api-server/qr-feedback/telegram-notify";

process.env.IJARA_QR_FEEDBACK_TELEGRAM_ENABLED = "true";
process.env.IJARA_QR_FEEDBACK_TELEGRAM_DRY_RUN = "1";

const prisma = new PrismaClient();

async function createAndNotify(
  qr: { id: string; workspaceId: string; codeIndex: number },
  ratingValue: 1 | 2 | 3 | 4 | 5,
  comment: string
) {
  const ratingMap = {
    1: "VERY_BAD",
    2: "BAD",
    3: "AVERAGE",
    4: "GOOD",
    5: "EXCELLENT",
  } as const;
  const row = await prisma.cleanlinessFeedback.create({
    data: {
      workspaceId: qr.workspaceId,
      qrCodeId: qr.id,
      rating: ratingMap[ratingValue],
      ratingValue,
      comment,
      status: "NEW",
      telegramDelivery: "PENDING",
      clientIpHash: createHash("sha256")
        .update(`smoke-${qr.codeIndex}-${Date.now()}`)
        .digest("hex")
        .slice(0, 32),
    },
  });
  const result = await notifyCleanlinessFeedbackTelegram(row.id);
  const again = await notifyCleanlinessFeedbackTelegram(row.id);
  const saved = await prisma.cleanlinessFeedback.findUniqueOrThrow({
    where: { id: row.id },
  });
  return { result, again, saved };
}

const q01 = await prisma.feedbackQrCode.findFirstOrThrow({
  where: { codeIndex: 1 },
});
const q32 = await prisma.feedbackQrCode.findFirstOrThrow({
  where: { codeIndex: 32 },
});

const a = await createAndNotify(q01, 5, "Direct dry-run QR01");
const b = await createAndNotify(q32, 2, "Direct dry-run QR32");

console.log(
  JSON.stringify(
    {
      q01: {
        delivery: a.saved.telegramDelivery,
        msg: a.saved.telegramMessageId,
        dupSkip: a.again.skipped,
        dryRun: Boolean(
          a.result && "dryRun" in a.result && a.result.dryRun
        ),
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
