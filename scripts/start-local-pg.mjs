/**
 * Start embedded PostgreSQL for local development (NOT Neon production).
 * Writes connection info to .data/local-pg.json
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const require = createRequire(path.join(root, "package.json"));
const prismaCli = require.resolve("prisma/build/index.js");
const { spawnSync } = await import("node:child_process");

const PORT = Number(process.env.LOCAL_PG_PORT || 55432);
const DATA_DIR = path.join(root, ".data", "local-pg");
const INFO_PATH = path.join(root, ".data", "local-pg.json");
const DB_NAME = "ijara_ai_dev";
const USER = "postgres";
const [REDACTED];

async function main() {
  const EmbeddedPostgres = (await import("embedded-postgres")).default;
  fs.mkdirSync(path.join(root, ".data"), { recursive: true });

  if (fs.existsSync(DATA_DIR)) {
    // Re-init clean local data dir if leftover lock
    try {
      fs.rmSync(DATA_DIR, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }

  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
  });

  console.log("Starting embedded PostgreSQL on port", PORT);
  await pg.initialise();
  await pg.start();
  try {
    await pg.createDatabase(DB_NAME);
  } catch (e) {
    const msg = String(e?.message || e);
    if (!/already exists/i.test(msg)) throw e;
  }

  const url = `postgresql://${USER}:${PASSWORD}@127.0.0.1:${PORT}/${DB_NAME}`;
  fs.writeFileSync(
    INFO_PATH,
    JSON.stringify(
      {
        databaseUrl: url,
        port: PORT,
        database: DB_NAME,
        startedAt: new Date().toISOString(),
        pid: process.pid,
        dataDir: DATA_DIR,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log("LOCAL_PG_URL", url.replace(PASSWORD, "***"));

  const schema = path.join(root, "server", "prisma", "schema.prisma");
  console.log("prisma db push...");
  const push = spawnSync(
    process.execPath,
    [prismaCli, "db", "push", `--schema=${schema}`, "--skip-generate", "--accept-data-loss"],
    {
      cwd: root,
      env: { ...process.env, DATABASE_URL: url, POSTGRES_PRISMA_URL: url },
      encoding: "utf8",
      shell: false,
      timeout: 300000,
    }
  );
  if (push.stdout) process.stdout.write(push.stdout);
  if (push.stderr) process.stderr.write(push.stderr);
  if (push.status !== 0) {
    console.error("db push failed");
    process.exit(1);
  }

  // Minimal admin seed (local only)
  const { PrismaClient } = await import("@prisma/client");
  const bcrypt = (await import("bcryptjs")).default;
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const email = "local@ijaraai.dev";
  const passwordPlain = "LocalDev@12345";
  const password = await bcrypt.hash(passwordPlain, 10);
  await prisma.user.upsert({
    where: { email },
    update: { password, isActive: true, role: "SUPER_ADMIN", isInternalAccount: true },
    create: {
      email,
      password,
      fullName: "Local Dev Admin",
      role: "SUPER_ADMIN",
      isInternalAccount: true,
      isActive: true,
    },
  });
  await prisma.$disconnect();
  console.log("LOCAL_LOGIN", email, passwordPlain);
  console.log("Embedded Postgres running. Keep this process alive.");
  console.log("INFO", INFO_PATH);

  // Keep alive
  await new Promise(() => {});
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
