import { claudeProvider } from "./claude.mjs";
import { codexProvider } from "./codex.mjs";

const PROVIDERS = {
  codex: codexProvider,
  claude: claudeProvider
};

export function getProviderChoices() {
  return ["auto", ...Object.keys(PROVIDERS)];
}

export function inspectProviders() {
  return Object.values(PROVIDERS).map((provider) => {
    try {
      const detected = provider.detect();
      return {
        name: provider.name,
        detected: Boolean(detected),
        detail: detected || null
      };
    } catch (error) {
      return {
        name: provider.name,
        detected: false,
        error: error.message
      };
    }
  });
}

export function readProviderSnapshot(name = "auto") {
  if (name === "auto") {
    for (const provider of Object.values(PROVIDERS)) {
      const detected = provider.detect();
      if (detected) {
        return provider.read();
      }
    }
    throw new Error("No supported provider data was detected locally");
  }

  const provider = PROVIDERS[name];
  if (!provider) {
    throw new Error(`Unknown provider: ${name}`);
  }

  return provider.read();
}
