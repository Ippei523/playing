import {
  getConfigPath,
  readConfigFile,
  readRuntimeBudget,
  readRuntimePreferences
} from "./config.mjs";
import { inspectProviders } from "./providers/index.mjs";
import { ensureSqliteAvailable } from "./providers/sqlite.mjs";

export function runDoctor() {
  const report = {
    sqlite3: inspectSqlite(),
    config: {
      path: getConfigPath(),
      values: readConfigFile()
    },
    providers: inspectProviders(),
    budget: readRuntimeBudget(),
    preferences: readRuntimePreferences()
  };

  return report;
}

function inspectSqlite() {
  try {
    ensureSqliteAvailable();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

export function renderDoctor(report) {
  const lines = [];
  lines.push("token-face doctor");
  lines.push("");
  lines.push(`sqlite3: ${report.sqlite3.ok ? "ok" : `missing (${report.sqlite3.error})`}`);
  lines.push(`config: ${Object.keys(report.config.values).length > 0 ? report.config.path : `missing (${report.config.path})`}`);
  for (const provider of report.providers) {
    if (provider.detected) {
      lines.push(`provider:${provider.name}: detected`);
    } else if (provider.error) {
      lines.push(`provider:${provider.name}: error (${provider.error})`);
    } else {
      lines.push(`provider:${provider.name}: not detected`);
    }
  }
  lines.push(`dailyTokenLimit: ${report.budget.dailyTokenLimit ?? "unset"}`);
  lines.push(`dailyBudgetUsd: ${report.budget.dailyBudgetUsd ?? "unset"}`);
  lines.push(`usdPerMillionTokens: ${report.budget.usdPerMillionTokens ?? "unset"}`);
  lines.push(`theme: ${report.preferences.theme}`);
  lines.push(`notifyAt: ${report.preferences.notifyAt.join(",")}`);
  lines.push(`port: ${report.preferences.port}`);
  return lines.join("\n");
}
