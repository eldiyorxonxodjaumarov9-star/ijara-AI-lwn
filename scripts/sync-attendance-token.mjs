/**
 * If TELEGRAM_BOT_TOKEN holds the new attendance bot token (and attendance token is stale),
 * move the valid token into IJARA_ATTENDANCE_BOT_TOKEN and clear TELEGRAM_BOT_TOKEN.
 * Never prints token values.
 */
import fs from "node:fs";

async function getMe(token) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const data = await res.json();
    if (!data.ok) return { ok: false, description: data.description || "fail" };
    return {
      ok: true,
      id: data.result.id,
      username: data.result.username,
      first_name: data.result.first_name,
    };
  } catch (e) {
    return { ok: false, description: String(e?.message || e) };
  }
}

function parseEnv(text) {
  const map = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    map.set(k, v);
  }
  return map;
}

function setKey(lines, key, value) {
  let found = false;
  const next = lines.map((line) => {
    if (line.match(new RegExp(`^${key}=`))) {
      found = true;
      return `${key}="${value}"`;
    }
    return line;
  });
  if (!found) next.push(`${key}="${value}"`);
  return next;
}

const path = ".env.local";
const raw = fs.readFileSync(path, "utf8");
const map = parseEnv(raw);
const mainTok = map.get("TELEGRAM_BOT_TOKEN") || "";
const attTok = map.get("IJARA_ATTENDANCE_BOT_TOKEN") || "";

const [mainMe, attMe] = await Promise.all([
  mainTok ? getMe(mainTok) : Promise.resolve({ ok: false, description: "empty" }),
  attTok ? getMe(attTok) : Promise.resolve({ ok: false, description: "empty" }),
]);

console.log(
  JSON.stringify(
    {
      mainGetMe: mainMe.ok ? "PASS" : "FAIL",
      mainUsername: mainMe.ok ? mainMe.username : null,
      mainFail: mainMe.ok ? null : mainMe.description,
      attendanceGetMe: attMe.ok ? "PASS" : "FAIL",
      attendanceUsername: attMe.ok ? attMe.username : null,
      attendanceFail: attMe.ok ? null : attMe.description,
      sameToken: Boolean(mainTok && attTok && mainTok === attTok),
    },
    null,
    2
  )
);

let chosen = "";
let source = "";
if (attMe.ok && attMe.username === "IjaraAIDavomatBot") {
  chosen = attTok;
  source = "attendance";
} else if (mainMe.ok && mainMe.username === "IjaraAIDavomatBot") {
  chosen = mainTok;
  source = "main";
} else if (attMe.ok) {
  chosen = attTok;
  source = "attendance_other";
} else if (mainMe.ok) {
  chosen = mainTok;
  source = "main_other";
}

if (!chosen) {
  console.log(JSON.stringify({ ok: false, reason: "no_valid_token" }));
  process.exit(1);
}

let lines = raw.split(/\r?\n/);
lines = setKey(lines, "IJARA_ATTENDANCE_BOT_TOKEN", chosen);
lines = setKey(lines, "IJARA_ATTENDANCE_ENABLED", "true");
// Keep main bot empty locally so we don't accidentally drive the wrong bot
lines = setKey(lines, "TELEGRAM_BOT_TOKEN", "");
fs.writeFileSync(path, lines.join("\n"), "utf8");

const verify = await getMe(chosen);
console.log(
  JSON.stringify(
    {
      ok: true,
      source,
      verifyGetMe: verify.ok ? "PASS" : "FAIL",
      username: verify.ok ? verify.username : null,
      botId: verify.ok ? verify.id : null,
      mainCleared: true,
    },
    null,
    2
  )
);
if (!verify.ok) process.exit(1);
