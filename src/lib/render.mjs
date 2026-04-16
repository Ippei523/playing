import readline from "node:readline";
import {
  BLUE,
  BOLD,
  DIM,
  MAGENTA,
  RED,
  RESET,
  YELLOW
} from "./constants.mjs";
import { buildSnapshot } from "./snapshot.mjs";
import { evaluateNotifications } from "./notify.mjs";

export function renderStatus(snapshot, options = {}) {
  console.log(buildStatusLines(snapshot, options).join("\n"));
}

export function watchStatus(seconds, providerName = "auto", options = {}) {
  let previousLines = [];
  let previousSnapshot = null;
  const initialSnapshot = buildSnapshot(providerName, { theme: options.theme });
  const initialLines = buildStatusLines(initialSnapshot, { watchSeconds: seconds });
  paintLines(previousLines, initialLines);
  previousLines = initialLines;
  previousSnapshot = initialSnapshot;

  setInterval(() => {
    const nextSnapshot = buildSnapshot(providerName, { theme: options.theme });
    const nextLines = buildStatusLines(nextSnapshot, { watchSeconds: seconds });
    paintLines(previousLines, nextLines);
    maybeEmitNotification(previousSnapshot, nextSnapshot, options.notifyAt);
    previousLines = nextLines;
    previousSnapshot = nextSnapshot;
  }, seconds * 1000);
}

function buildStatusLines(snapshot, options = {}) {
  const accent = colorForMood(snapshot.status.mood);
  const title = snapshot.latestThread?.title || "No thread found";
  const model = snapshot.latestThread?.model || "unknown";
  const cwd = snapshot.latestThread?.cwd || "-";
  const updatedAgo = snapshot.latestThread
    ? formatAge(snapshot.latestThread.updatedAtEpoch)
    : "unknown";
  const lines = [];

  lines.push(`${accent}${BOLD}${snapshot.status.face} ${snapshot.status.themeTitle}${RESET}`);
  lines.push(`${accent}${snapshot.status.line}${RESET}`);
  if (options.watchSeconds) {
    lines.push(
      `${DIM}provider=${snapshot.provider}  |  watching every ${options.watchSeconds}s  |  Ctrl+C to exit${RESET}`
    );
  }
  lines.push("");
  lines.push(`${BOLD}Provider${RESET}: ${snapshot.provider}`);
  lines.push(`${BOLD}Mood${RESET}: ${snapshot.status.mood}`);
  lines.push("");
  lines.push(`${BOLD}Today${RESET}: ${formatNumber(snapshot.metrics.todayTokens)} tokens / ${snapshot.metrics.todayMessages} messages`);
  lines.push(`${BOLD}1h${RESET}: ${formatNumber(snapshot.metrics.lastHourTokens)} tokens / ${snapshot.metrics.lastHourMessages} messages`);
  lines.push(buildRateLine(snapshot));
  lines.push(buildLimitLine(snapshot));

  lines.push("");
  lines.push(`${BOLD}Latest thread${RESET}: ${trimText(title, 72)}`);
  lines.push(`${BOLD}Model${RESET}: ${model}`);
  lines.push(`${BOLD}Updated${RESET}: ${updatedAgo}`);
  lines.push(`${BOLD}Cwd${RESET}: ${cwd}`);
  lines.push(`${DIM}Source: ${snapshot.sourceLabel}${RESET}`);

  return lines;
}

function buildRateLine(snapshot) {
  if (typeof snapshot.budget.tokenLimitRate === "number") {
    return `${BOLD}Rate${RESET}: ${(snapshot.budget.tokenLimitRate * 100).toFixed(1)}% of daily token limit`;
  }
  if (typeof snapshot.budget.budgetRatio === "number") {
    return `${BOLD}Rate${RESET}: ${(snapshot.budget.budgetRatio * 100).toFixed(1)}% of daily budget`;
  }
  return `${DIM}Rate: unavailable. Run token-face init or set TOKEN_FACE_DAILY_TOKEN_LIMIT / TOKEN_FACE_DAILY_BUDGET_USD.${RESET}`;
}

function buildLimitLine(snapshot) {
  if (typeof snapshot.budget.dailyTokenLimit === "number") {
    const remaining = Math.max(0, Math.round(snapshot.budget.dailyTokenLimit - snapshot.metrics.todayTokens));
    return `${BOLD}Limit${RESET}: ${formatNumber(snapshot.budget.dailyTokenLimit)} tokens/day (${formatNumber(remaining)} left)`;
  }
  if (typeof snapshot.budget.dailyBudgetUsd === "number") {
    return `${BOLD}Limit${RESET}: $${snapshot.budget.dailyBudgetUsd.toFixed(2)}/day`;
  }
  return `${DIM}Limit: unavailable. Run token-face init or set TOKEN_FACE_DAILY_TOKEN_LIMIT / TOKEN_FACE_DAILY_BUDGET_USD.${RESET}`;
}

function paintLines(previousLines, nextLines) {
  if (previousLines.length === 0) {
    process.stdout.write(`${nextLines.join("\n")}\n`);
    return;
  }

  readline.moveCursor(process.stdout, 0, -previousLines.length);

  const maxLines = Math.max(previousLines.length, nextLines.length);
  for (let index = 0; index < maxLines; index += 1) {
    readline.cursorTo(process.stdout, 0);
    if (nextLines[index] !== previousLines[index]) {
      readline.clearLine(process.stdout, 0);
      process.stdout.write(nextLines[index] ?? "");
    }
    if (index < maxLines - 1) {
      readline.moveCursor(process.stdout, 0, 1);
    }
  }

  readline.cursorTo(process.stdout, 0);
  readline.moveCursor(process.stdout, 0, 1);
}

function colorForMood(mood) {
  if (mood === "calm") return BLUE;
  if (mood === "focused") return GREEN;
  if (mood === "strained") return YELLOW;
  return MAGENTA;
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

function maybeEmitNotification(previousSnapshot, nextSnapshot, notifyAt = [70, 90, 100]) {
  const before = evaluateNotifications(previousSnapshot, notifyAt);
  const after = evaluateNotifications(nextSnapshot, notifyAt);
  if (after.rate === null) return;

  const newlyBreached = after.breached.filter((threshold) => !before.breached.includes(threshold));
  if (newlyBreached.length === 0) return;

  process.stdout.write(`\n${RED}${BOLD}notify${RESET}: rate ${after.rate.toFixed(1)}% crossed ${newlyBreached.join(", ")}\n`);
}
