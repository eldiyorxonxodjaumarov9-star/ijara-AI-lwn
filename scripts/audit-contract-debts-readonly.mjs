/**
 * READ-ONLY production audit: active contracts vs computed debts.
 * Does not write. Requires DATABASE_URL (Neon) in .env.local.
 *
 * Usage: node scripts/audit-contract-debts-readonly.mjs
 */
import fs from "fs";
import { PrismaClient } from "@prisma/client";

function readDatabaseUrl(filePath) {
  if (!fs.existsSync(filePath)) return null;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed.startsWith("DATABASE_URL=")) {
      let val = trimmed.slice("DATABASE_URL=".length).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      return val;
    }
  }
  return null;
}

function classifyHost(raw) {
  try {
    const h = new URL(raw).hostname.toLowerCase();
    if (h.includes("neon.tech")) return "cloud-neon";
    if (h === "localhost" || h === "127.0.0.1") return "localhost";
    return "remote";
  } catch {
    return "invalid";
  }
}

const TASHKENT_TZ = "Asia/Tashkent";

function tashkentParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: TASHKENT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const [year, month, day] = formatter.format(date).split("-").map(Number);
  return { year, month, day };
}

function cmp(a, b) {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addOneDay(p) {
  const dim = daysInMonth(p.year, p.month);
  if (p.day < dim) return { ...p, day: p.day + 1 };
  if (p.month < 12) return { year: p.year, month: p.month + 1, day: 1 };
  return { year: p.year + 1, month: 1, day: 1 };
}

function* eachMonth(from, until) {
  let y = from.year;
  let m = from.month;
  while (y < until.year || (y === until.year && m <= until.month)) {
    yield { year: y, month: m };
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
}

function billingDue(start, year, month, paymentDay) {
  let day = Math.min(paymentDay, daysInMonth(year, month));
  if (year === start.year && month === start.month) day = Math.max(day, start.day);
  return { year, month, day };
}

function overdueMonths(start, end, paymentDay, today) {
  const until = cmp(end, today) < 0 ? end : today;
  const out = [];
  for (const { year, month } of eachMonth(start, until)) {
    const due = billingDue(start, year, month, paymentDay);
    if (cmp(due, today) > 0) continue;
    if (cmp(due, end) >= 0) continue;
    out.push({ year, month, due });
  }
  return out;
}

function paymentDayOf(tenant, contract) {
  if (tenant?.paymentDueDate) {
    return tashkentParts(tenant.paymentDueDate).day;
  }
  return tashkentParts(contract.startDate).day;
}

const url =
  process.env.DATABASE_URL ||
  readDatabaseUrl(".env.local") ||
  readDatabaseUrl(".env");
const hostKind = url ? classifyHost(url) : "missing";

if (!url) {
  console.log(JSON.stringify({ ok: false, reason: "DATABASE_URL missing" }, null, 2));
  process.exit(1);
}

if (hostKind !== "cloud-neon" && process.env.ALLOW_NON_NEON_AUDIT !== "1") {
  console.log(
    JSON.stringify(
      {
        ok: false,
        hostKind,
        reason: "Refusing non-Neon audit without ALLOW_NON_NEON_AUDIT=1",
      },
      null,
      2
    )
  );
  process.exit(1);
}

const prisma = new PrismaClient({ datasources: { db: { url } } });
const today = tashkentParts(new Date());

try {
  const workspaces = await prisma.workspace.findMany({
    select: { id: true, name: true },
    take: 20,
  });

  const reports = [];
  for (const ws of workspaces) {
    const contracts = await prisma.contract.findMany({
      where: { workspaceId: ws.id, status: "ACTIVE" },
      include: {
        tenant: true,
        payments: { select: { amount: true, periodYear: true, periodMonth: true, paymentDate: true } },
        debtAdjustments: { where: { type: "WRITE_OFF" }, select: { amount: true } },
      },
    });

    const manual = await prisma.manualDebt.findMany({
      where: {
        workspaceId: ws.id,
        status: { in: ["OPEN", "PARTIAL"] },
      },
      select: { remainingAmount: true, originalAmount: true, status: true },
    });

    let overdueContractCount = 0;
    let computedDebt = 0;
    let zeroRent = 0;
    let pastEndActive = 0;
    let monthsDueZero = 0;

    for (const c of contracts) {
      if (!c.monthlyRent || c.monthlyRent <= 0) zeroRent += 1;
      const start = tashkentParts(c.startDate);
      const formalEnd = tashkentParts(c.endDate);
      if (cmp(formalEnd, today) <= 0) pastEndActive += 1;

      const departed = Boolean(c.tenant?.leftAt);
      let end = formalEnd;
      if (c.tenant?.leftAt) {
        const left = tashkentParts(c.tenant.leftAt);
        if (cmp(left, end) < 0) end = left;
      }
      if (!departed && cmp(end, today) <= 0) end = addOneDay(today);

      const day = paymentDayOf(c.tenant, c);
      const months = overdueMonths(start, end, day, today);
      if (months.length === 0) {
        monthsDueZero += 1;
        continue;
      }

      const expected = months.length * c.monthlyRent;
      let paid = c.payments.reduce((s, p) => s + (p.amount || 0), 0);
      const written = c.debtAdjustments.reduce((s, a) => s + a.amount, 0);
      const remaining = Math.max(0, expected - paid - written);
      if (remaining > 0) {
        overdueContractCount += 1;
        computedDebt += remaining;
      }
    }

    const manualTotal = manual.reduce((s, m) => s + (m.remainingAmount || 0), 0);

    reports.push({
      workspaceId: ws.id,
      workspaceName: ws.name,
      activeContracts: contracts.length,
      pastFormalEndActive: pastEndActive,
      zeroMonthlyRent: zeroRent,
      monthsDueZeroAfterFixLogic: monthsDueZero,
      overdueContractsEstimated: overdueContractCount,
      contractDebtEstimated: computedDebt,
      manualDebtCount: manual.length,
      manualDebtRemaining: manualTotal,
      totalEstimated: computedDebt + manualTotal,
    });
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        hostKind,
        readOnly: true,
        tashkentToday: today,
        note: "Estimates use fixed ACTIVE billing window; payments allocated loosely (sum), not full FIFO.",
        reports,
      },
      null,
      2
    )
  );
} catch (e) {
  console.log(
    JSON.stringify({
      ok: false,
      hostKind,
      error: e instanceof Error ? e.message : String(e),
    })
  );
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
