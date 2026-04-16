import { execFileSync } from "node:child_process";

export function ensureSqliteAvailable() {
  try {
    execFileSync("sqlite3", ["-version"], { stdio: "ignore" });
  } catch {
    throw new Error("sqlite3 command is required but was not found");
  }
}

export function runSql(dbPath, sql) {
  const output = execFileSync("sqlite3", ["-json", dbPath, sql], {
    encoding: "utf8"
  });
  const trimmed = output.trim();
  return trimmed ? JSON.parse(trimmed) : [];
}
