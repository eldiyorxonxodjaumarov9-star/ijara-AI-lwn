/**
 * Restart embedded Postgres using existing .data/local-pg (no wipe).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const require = createRequire(path.join(root, "package.json"));
const PORT = Number(process.env.LOCAL_PG_PORT || 55432);
const DATA_DIR = path.join(root, ".data", "local-pg");
const INFO_PATH = path.join(root, ".data", "local-pg.json");
const DB_NAME = "ijara_ai_dev";
const USER = "postgres";
const [REDACTED];

if (!fs.existsSync(DATA_DIR)) {
  console.error("Missing data dir:", DATA_DIR);
  process.exit(1);
}

const EmbeddedPostgres = (await import("embedded-postgres")).default;
const pg = new EmbeddedPostgres({
  databaseDir: DATA_DIR,
  user: USER,
  password: PASSWORD,
  port: PORT,
  persistent: true,
});

console.log("Starting existing embedded PostgreSQL on port", PORT);
await pg.start();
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
      keepData: true,
    },
    null,
    2
  ),
  "utf8"
);
console.log("LOCAL_PG_URL", url.replace(PASSWORD, "***"));
console.log("Embedded Postgres running (keep-data). Keep this process alive.");
await new Promise(() => {});
