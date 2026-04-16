#!/usr/bin/env node

import process from "node:process";
import { RED, RESET } from "./lib/constants.mjs";
import { buildSnapshot, getProviderChoices } from "./lib/snapshot.mjs";
import { renderStatus, watchStatus } from "./lib/render.mjs";
import { runDoctor, renderDoctor } from "./lib/doctor.mjs";
import { evaluateNotifications, renderNotification } from "./lib/notify.mjs";
import { startServer } from "./lib/server.mjs";
import { readRuntimePreferences, writeConfigFile } from "./lib/config.mjs";

main();

function main() {
  const args = parseCliArgs(process.argv.slice(2));

  if (args.command === "help" || args.help) {
    printHelp();
    return;
  }

  try {
    if (args.command === "status") {
      renderStatus(buildSnapshot(args.provider, { theme: args.theme }));
      return;
    }

    if (args.command === "json") {
      console.log(JSON.stringify(buildSnapshot(args.provider, { theme: args.theme }), null, 2));
      return;
    }

    if (args.command === "watch") {
      watchStatus(args.intervalSeconds, args.provider, {
        theme: args.theme,
        notifyAt: args.notifyAt
      });
      return;
    }

    if (args.command === "init") {
      const result = writeConfigFile({
        dailyTokenLimit: args.dailyTokenLimit,
        dailyBudgetUsd: args.dailyBudgetUsd,
        usdPerMillionTokens: args.usdPerMillionTokens,
        theme: args.theme,
        port: args.port,
        notifyAt: args.notifyAt.length > 0 ? args.notifyAt : undefined
      });
      console.log(`token-face config written to ${result.configPath}`);
      console.log(JSON.stringify(result.config, null, 2));
      return;
    }

    if (args.command === "doctor") {
      console.log(renderDoctor(runDoctor()));
      return;
    }

    if (args.command === "notify") {
      const snapshot = buildSnapshot(args.provider, { theme: args.theme });
      console.log(renderNotification(evaluateNotifications(snapshot, args.notifyAt)));
      return;
    }

    if (args.command === "serve" || args.command === "daemon") {
      const server = startServer({
        port: args.port,
        provider: args.provider,
        theme: args.theme
      });
      server.on("listening", () => {
        const address = server.address();
        const resolvedPort = typeof address === "object" && address ? address.port : args.port;
        console.log(`token-face ${args.command} listening on http://127.0.0.1:${resolvedPort}`);
      });
      server.on("error", (error) => {
        console.error(`${RED}token-face error:${RESET} ${error.message}`);
        process.exitCode = 1;
      });
      return;
    }

    console.error(`Unknown command: ${args.command}`);
    printHelp();
    process.exitCode = 1;
  } catch (error) {
    console.error(`${RED}token-face error:${RESET} ${error.message}`);
    process.exitCode = 1;
  }
}

function parseCliArgs(argv) {
  let command = "watch";
  let intervalSeconds = 5;
  let provider = process.env.TOKEN_FACE_PROVIDER || "auto";
  const preferences = readRuntimePreferences();
  let help = false;
  let theme = preferences.theme;
  let port = preferences.port;
  let notifyAt = preferences.notifyAt;
  let dailyTokenLimit;
  let dailyBudgetUsd;
  let usdPerMillionTokens;
  let index = 0;

  if (argv[0] && !argv[0].startsWith("-")) {
    command = argv[0];
    index = 1;
  }

  while (index < argv.length) {
    const value = argv[index];

    if (value === "--help" || value === "-h") {
      help = true;
      index += 1;
      continue;
    }

    if (value === "--provider") {
      provider = argv[index + 1] || provider;
      index += 2;
      continue;
    }

    if (value === "--theme") {
      theme = argv[index + 1] || theme;
      index += 2;
      continue;
    }

    if (value === "--port") {
      port = Number.parseInt(argv[index + 1] || `${port}`, 10);
      index += 2;
      continue;
    }

    if (value === "--daily-token-limit") {
      dailyTokenLimit = Number.parseFloat(argv[index + 1] || "");
      index += 2;
      continue;
    }

    if (value === "--daily-budget-usd") {
      dailyBudgetUsd = Number.parseFloat(argv[index + 1] || "");
      index += 2;
      continue;
    }

    if (value === "--usd-per-1m-tokens") {
      usdPerMillionTokens = Number.parseFloat(argv[index + 1] || "");
      index += 2;
      continue;
    }

    if (value === "--notify-at") {
      notifyAt = (argv[index + 1] || "")
        .split(",")
        .map((item) => Number.parseInt(item.trim(), 10))
        .filter((item) => Number.isFinite(item));
      index += 2;
      continue;
    }

    if (command === "watch" && /^\d+$/.test(value)) {
      intervalSeconds = Number.parseInt(value, 10);
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${value}`);
  }

  return {
    command,
    intervalSeconds: Number.isFinite(intervalSeconds) && intervalSeconds > 0 ? intervalSeconds : 5,
    provider,
    theme,
    port: Number.isFinite(port) && port > 0 ? port : preferences.port,
    notifyAt,
    dailyTokenLimit: Number.isFinite(dailyTokenLimit) ? dailyTokenLimit : undefined,
    dailyBudgetUsd: Number.isFinite(dailyBudgetUsd) ? dailyBudgetUsd : undefined,
    usdPerMillionTokens: Number.isFinite(usdPerMillionTokens) ? usdPerMillionTokens : undefined,
    help
  };
}

function printHelp() {
  console.log(`token-face

Usage:
  token-face
  token-face status [--provider auto|codex|claude]
  token-face watch [seconds] [--provider auto|codex|claude]
  token-face json [--provider auto|codex|claude]
  token-face init [--daily-token-limit N] [--daily-budget-usd N] [--usd-per-1m-tokens N]
  token-face doctor
  token-face notify
  token-face serve [--port 4311]
  token-face daemon [--port 4311]
  token-face help

Providers:
  ${getProviderChoices().join(", ")}

Environment:
  TOKEN_FACE_PROVIDER
  TOKEN_FACE_THEME
  TOKEN_FACE_NOTIFY_AT
  TOKEN_FACE_PORT
  TOKEN_FACE_CONFIG
  CODEX_HOME
  TOKEN_FACE_DAILY_TOKEN_LIMIT
  TOKEN_FACE_USD_PER_1M_TOKENS
  TOKEN_FACE_DAILY_BUDGET_USD`);
}
