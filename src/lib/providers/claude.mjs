import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CANDIDATE_DIRS = [
  path.join(os.homedir(), ".claude"),
  path.join(os.homedir(), ".config", "claude"),
  path.join(os.homedir(), ".config", "Claude")
];

export const claudeProvider = {
  name: "claude",
  detect: detectClaude,
  read: readClaudeSnapshot
};

function detectClaude() {
  for (const candidate of CANDIDATE_DIRS) {
    if (fs.existsSync(candidate)) {
      return { homePath: candidate };
    }
  }
  return null;
}

function readClaudeSnapshot() {
  const detected = detectClaude();
  if (!detected) {
    throw new Error("Claude data was not found in the known local paths");
  }

  throw new Error(
    `Claude provider was detected at ${detected.homePath}, but usage parsing is not implemented yet`
  );
}
