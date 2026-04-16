import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ensureSqliteAvailable, runSql } from "./sqlite.mjs";

export const codexProvider = {
  name: "codex",
  detect: detectCodex,
  read: readCodexSnapshot
};

function detectCodex() {
  const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  if (!fs.existsSync(codexHome)) {
    return null;
  }

  const stateDb = findLatestStateDb(codexHome);
  return stateDb ? { codexHome, stateDb } : null;
}

function readCodexSnapshot() {
  const detected = detectCodex();
  if (!detected) {
    throw new Error("Codex data was not found. Set CODEX_HOME if your data is not in ~/.codex");
  }

  const { codexHome, stateDb } = detected;
  const historyFile = path.join(codexHome, "history.jsonl");
  const now = new Date();
  const nowEpoch = Math.floor(now.getTime() / 1000);
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const startOfDayEpoch = Math.floor(startOfDay.getTime() / 1000);
  const hourAgo = nowEpoch - 3600;
  const fifteenMinutesAgo = nowEpoch - 900;

  ensureSqliteAvailable();

  const totals = runSql(
    stateDb,
    `select
      count(*) as session_count,
      coalesce(sum(tokens_used), 0) as lifetime_tokens,
      coalesce(sum(case when updated_at >= ${startOfDayEpoch} then tokens_used else 0 end), 0) as today_tokens,
      coalesce(sum(case when updated_at >= ${hourAgo} then tokens_used else 0 end), 0) as last_hour_tokens,
      coalesce(sum(case when updated_at >= ${fifteenMinutesAgo} then 1 else 0 end), 0) as active_threads
    from threads;`
  )[0];

  const latestThread = runSql(
    stateDb,
    `select
      id,
      title,
      updated_at,
      tokens_used,
      coalesce(model, '') as model,
      coalesce(cwd, '') as cwd
    from threads
    order by updated_at desc
    limit 1;`
  )[0];

  const todayMessages = countHistoryMessages(historyFile, startOfDayEpoch);
  const lastHourMessages = countHistoryMessages(historyFile, hourAgo);

  return {
    provider: "codex",
    sourceLabel: stateDb,
    generatedAt: now.toISOString(),
    homePath: codexHome,
    metrics: {
      sessionCount: Number(totals.session_count),
      lifetimeTokens: Number(totals.lifetime_tokens),
      todayTokens: Number(totals.today_tokens),
      lastHourTokens: Number(totals.last_hour_tokens),
      todayMessages,
      lastHourMessages,
      activeThreads: Number(totals.active_threads)
    },
    latestThread: latestThread
      ? {
          id: latestThread.id,
          title: latestThread.title,
          updatedAtEpoch: Number(latestThread.updated_at),
          updatedAtIso: new Date(Number(latestThread.updated_at) * 1000).toISOString(),
          tokensUsed: Number(latestThread.tokens_used),
          model: latestThread.model,
          cwd: latestThread.cwd
        }
      : null
  };
}

function findLatestStateDb(codexHome) {
  const entries = fs.readdirSync(codexHome)
    .filter((entry) => /^state_\d+\.sqlite$/.test(entry))
    .map((entry) => {
      const fullPath = path.join(codexHome, entry);
      const stat = fs.statSync(fullPath);
      return { fullPath, mtimeMs: stat.mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  return entries[0]?.fullPath ?? null;
}

function countHistoryMessages(historyFile, thresholdEpoch) {
  if (!fs.existsSync(historyFile)) {
    return 0;
  }

  const lines = fs.readFileSync(historyFile, "utf8").split("\n");
  let count = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const item = JSON.parse(line);
      if (typeof item.ts === "number" && item.ts >= thresholdEpoch) {
        count += 1;
      }
    } catch {
      continue;
    }
  }
  return count;
}
