import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function readRuntimeBudget() {
  const fileConfig = readConfigFile();
  const dailyTokenLimit = readNumberEnv(
    "TOKEN_FACE_DAILY_TOKEN_LIMIT",
    "CODEX_PET_DAILY_TOKEN_LIMIT"
  ) ?? fileConfig.dailyTokenLimit ?? null;
  const usdPerMillionTokens = readNumberEnv(
    "TOKEN_FACE_USD_PER_1M_TOKENS",
    "CODEX_PET_USD_PER_1M_TOKENS"
  ) ?? fileConfig.usdPerMillionTokens ?? null;
  const dailyBudgetUsd = readNumberEnv(
    "TOKEN_FACE_DAILY_BUDGET_USD",
    "CODEX_PET_DAILY_BUDGET_USD"
  ) ?? fileConfig.dailyBudgetUsd ?? null;

  return {
    dailyTokenLimit,
    usdPerMillionTokens,
    dailyBudgetUsd
  };
}

export function readRuntimePreferences() {
  const fileConfig = readConfigFile();
  return {
    theme: process.env.TOKEN_FACE_THEME || fileConfig.theme || "default",
    notifyAt: readListEnv("TOKEN_FACE_NOTIFY_AT") ?? fileConfig.notifyAt ?? [70, 90, 100],
    port: readNumberEnv("TOKEN_FACE_PORT") ?? fileConfig.port ?? 4311
  };
}

export function getConfigPath() {
  return path.join(os.homedir(), ".config", "token-face", "config.json");
}

export function readConfigFile() {
  const configPath = getConfigPath();
  if (!fs.existsSync(configPath)) {
    return {};
  }

  try {
    return JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch {
    return {};
  }
}

export function writeConfigFile(partialConfig) {
  const configPath = getConfigPath();
  const current = readConfigFile();
  const next = {
    ...current,
    ...removeUndefined(partialConfig)
  };

  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(next, null, 2) + "\n", "utf8");

  return {
    configPath,
    config: next
  };
}

function readNumberEnv(...names) {
  for (const name of names) {
    const value = process.env[name];
    if (!value) continue;
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return null;
}

function readListEnv(name) {
  const value = process.env[name];
  if (!value) return null;
  const parsed = value
    .split(",")
    .map((item) => Number.parseInt(item.trim(), 10))
    .filter((item) => Number.isFinite(item));
  return parsed.length > 0 ? parsed : null;
}

function removeUndefined(value) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined)
  );
}
