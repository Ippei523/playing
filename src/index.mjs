#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { execFileSync } from "node:child_process";

const RESET = "\u001b[0m";
const DIM = "\u001b[2m";
const BOLD = "\u001b[1m";
const RED = "\u001b[31m";
const GREEN = "\u001b[32m";
const YELLOW = "\u001b[33m";
const BLUE = "\u001b[34m";
const MAGENTA = "\u001b[35m";
const CYAN = "\u001b[36m";

const FACES = {
  calm: "( ^_^ )",
  focused: "( -_- )",
  strained: "( ._. )",
  broke: "( x_x )"
};

const MOOD_LINES = {
  calm: "今日はまだ余裕があります。",
  focused: "働いていますが、まだ制御できています。",
  strained: "かなり稼働しています。少し休ませたい状態です。",
  broke: "使いすぎ圧が強いです。予算かペースを見直したいです。"
};

function main() {
  const command = process.argv[2] || "watch";

  if (command === "help" || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  try {
    if (command === "status") {
      renderStatus(buildSnapshot());
      return;
    }

    if (command === "json") {
      console.log(JSON.stringify(buildSnapshot(), null, 2));
      return;
    }

    if (command === "watch") {
      const interval = Number.parseInt(process.argv[3] || "5", 10);
      watch(Number.isFinite(interval) && interval > 0 ? interval : 5);
      return;
    }

    console.error(`Unknown command: ${command}`);
    printHelp();
    process.exitCode = 1;
  } catch (error) {
    console.error(`${RED}face error:${RESET} ${error.message}`);
    process.exitCode = 1;
  }
}

function printHelp() {
  console.log(`face

Usage:
  face
  face status
  face watch [seconds]
  face json
  face help

Environment:
  CODEX_HOME
  CODEX_PET_USD_PER_1M_TOKENS
  CODEX_PET_DAILY_BUDGET_USD`);
}

function watch(seconds) {
  renderStatus(buildSnapshot(), { watchSeconds: seconds });
  setInterval(() => {
    process.stdout.write("\u001bc");
    renderStatus(buildSnapshot(), { watchSeconds: seconds });
  }, seconds * 1000);
}

function buildSnapshot(explicitCodexHome) {
  const codexHome = explicitCodexHome || process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  const stateDb = findLatestStateDb(codexHome);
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
  const pricing = readPricing();
  const estimatedCostToday = pricing.usdPerMillionTokens
    ? Number(((Number(totals.today_tokens) / 1_000_000) * pricing.usdPerMillionTokens).toFixed(4))
    : null;
  const budgetRatio = estimatedCostToday !== null && pricing.dailyBudgetUsd
    ? estimatedCostToday / pricing.dailyBudgetUsd
    : null;

  const status = computeStatus({
    todayTokens: Number(totals.today_tokens),
    lastHourTokens: Number(totals.last_hour_tokens),
    todayMessages,
    lastHourMessages,
    activeThreads: Number(totals.active_threads),
    budgetRatio
  });

  return {
    codexHome,
    stateDb,
    generatedAt: now.toISOString(),
    metrics: {
      sessionCount: Number(totals.session_count),
      lifetimeTokens: Number(totals.lifetime_tokens),
      todayTokens: Number(totals.today_tokens),
      lastHourTokens: Number(totals.last_hour_tokens),
      todayMessages,
      lastHourMessages,
      activeThreads: Number(totals.active_threads),
      estimatedCostTodayUsd: estimatedCostToday
    },
    budget: {
      usdPerMillionTokens: pricing.usdPerMillionTokens,
      dailyBudgetUsd: pricing.dailyBudgetUsd,
      budgetRatio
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
      : null,
    status
  };
}

function computeStatus(input) {
  let stress = 0;

  stress += Math.min(input.todayTokens / 120000, 45);
  stress += Math.min(input.lastHourTokens / 50000, 30);
  stress += Math.min(input.todayMessages * 1.8, 15);
  stress += Math.min(input.lastHourMessages * 2.5, 10);
  stress += Math.min(input.activeThreads * 8, 16);

  if (typeof input.budgetRatio === "number") {
    if (input.budgetRatio >= 1.5) stress += 30;
    else if (input.budgetRatio >= 1.0) stress += 18;
    else if (input.budgetRatio >= 0.7) stress += 8;
  }

  const clampedStress = Math.max(0, Math.min(100, Math.round(stress)));
  const hp = Math.max(0, 100 - clampedStress);
  const focus = Math.max(0, 100 - Math.round(clampedStress * 0.7));

  if (clampedStress >= 85) {
    return makeStatus("broke", hp, focus, clampedStress);
  }
  if (clampedStress >= 60) {
    return makeStatus("strained", hp, focus, clampedStress);
  }
  if (clampedStress >= 30) {
    return makeStatus("focused", hp, focus, clampedStress);
  }
  return makeStatus("calm", hp, focus, clampedStress);
}

function makeStatus(mood, hp, focus, stress) {
  return {
    mood,
    hp,
    focus,
    stress,
    face: FACES[mood],
    line: MOOD_LINES[mood]
  };
}

function renderStatus(snapshot, options = {}) {
  const accent = colorForMood(snapshot.status.mood);
  const title = snapshot.latestThread?.title || "No thread found";
  const model = snapshot.latestThread?.model || "unknown";
  const cwd = snapshot.latestThread?.cwd || "-";
  const updatedAgo = snapshot.latestThread
    ? formatAge(snapshot.latestThread.updatedAtEpoch)
    : "unknown";

  console.log(`${accent}${BOLD}${snapshot.status.face} Token Face${RESET}`);
  console.log(`${accent}${snapshot.status.line}${RESET}`);
  if (options.watchSeconds) {
    console.log(`${DIM}watching every ${options.watchSeconds}s  |  Ctrl+C to exit${RESET}`);
  }
  console.log("");
  console.log(`${BOLD}Mood${RESET}: ${snapshot.status.mood}`);
  console.log(`${BOLD}HP${RESET}: ${bar(snapshot.status.hp, GREEN)} ${snapshot.status.hp}`);
  console.log(`${BOLD}Focus${RESET}: ${bar(snapshot.status.focus, CYAN)} ${snapshot.status.focus}`);
  console.log(`${BOLD}Stress${RESET}: ${bar(snapshot.status.stress, RED)} ${snapshot.status.stress}`);
  console.log("");
  console.log(`${BOLD}Today${RESET}: ${formatNumber(snapshot.metrics.todayTokens)} tokens / ${snapshot.metrics.todayMessages} messages`);
  console.log(`${BOLD}1h${RESET}: ${formatNumber(snapshot.metrics.lastHourTokens)} tokens / ${snapshot.metrics.lastHourMessages} messages`);
  console.log(`${BOLD}Lifetime${RESET}: ${formatNumber(snapshot.metrics.lifetimeTokens)} tokens across ${snapshot.metrics.sessionCount} sessions`);

  if (snapshot.metrics.estimatedCostTodayUsd !== null) {
    const ratioText = snapshot.budget.budgetRatio
      ? ` (${(snapshot.budget.budgetRatio * 100).toFixed(0)}% of daily budget)`
      : "";
    console.log(`${BOLD}Estimated cost today${RESET}: $${snapshot.metrics.estimatedCostTodayUsd.toFixed(4)}${ratioText}`);
  } else {
    console.log(`${DIM}Estimated cost today: unavailable. Set CODEX_PET_USD_PER_1M_TOKENS to enable it.${RESET}`);
  }

  console.log("");
  console.log(`${BOLD}Latest thread${RESET}: ${trimText(title, 72)}`);
  console.log(`${BOLD}Model${RESET}: ${model}`);
  console.log(`${BOLD}Updated${RESET}: ${updatedAgo}`);
  console.log(`${BOLD}Cwd${RESET}: ${cwd}`);
  console.log(`${DIM}Source DB: ${snapshot.stateDb}${RESET}`);
}

function colorForMood(mood) {
  if (mood === "calm") return BLUE;
  if (mood === "focused") return GREEN;
  if (mood === "strained") return YELLOW;
  return MAGENTA;
}

function bar(value, color) {
  const units = Math.max(0, Math.min(20, Math.round(value / 5)));
  return `${color}${"█".repeat(units)}${DIM}${"░".repeat(20 - units)}${RESET}`;
}

function findLatestStateDb(codexHome) {
  if (!fs.existsSync(codexHome)) {
    throw new Error(`Codex home not found: ${codexHome}`);
  }

  const entries = fs.readdirSync(codexHome)
    .filter((entry) => /^state_\d+\.sqlite$/.test(entry))
    .map((entry) => {
      const fullPath = path.join(codexHome, entry);
      const stat = fs.statSync(fullPath);
      return { fullPath, mtimeMs: stat.mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  if (entries.length === 0) {
    throw new Error(`No state_*.sqlite found in ${codexHome}`);
  }

  return entries[0].fullPath;
}

function ensureSqliteAvailable() {
  try {
    execFileSync("sqlite3", ["-version"], { stdio: "ignore" });
  } catch {
    throw new Error("sqlite3 command is required but was not found");
  }
}

function runSql(dbPath, sql) {
  const output = execFileSync(
    "sqlite3",
    ["-json", dbPath, sql],
    { encoding: "utf8" }
  );
  const trimmed = output.trim();
  return trimmed ? JSON.parse(trimmed) : [];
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

function readPricing() {
  const usdPerMillionTokens = readNumberEnv("CODEX_PET_USD_PER_1M_TOKENS");
  const dailyBudgetUsd = readNumberEnv("CODEX_PET_DAILY_BUDGET_USD");
  return { usdPerMillionTokens, dailyBudgetUsd };
}

function readNumberEnv(name) {
  const value = process.env[name];
  if (!value) return null;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatAge(epochSeconds) {
  const delta = Math.max(0, Math.floor(Date.now() / 1000) - epochSeconds);
  if (delta < 60) return `${delta}s ago`;
  if (delta < 3600) return `${Math.floor(delta / 60)}m ago`;
  if (delta < 86400) return `${Math.floor(delta / 3600)}h ago`;
  return `${Math.floor(delta / 86400)}d ago`;
}

function trimText(text, maxLength) {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 3)}...`;
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(value);
}

main();
