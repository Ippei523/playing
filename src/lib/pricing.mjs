// Official OpenAI pricing presets from https://openai.com/api/pricing/ checked on 2026-03-30.
const OPENAI_PRICING_PRESETS = {
  "gpt-5.4": { inputUsdPer1M: 2.5, outputUsdPer1M: 15.0, source: "official-openai-pricing" },
  "gpt-5.4-mini": { inputUsdPer1M: 0.75, outputUsdPer1M: 4.5, source: "official-openai-pricing" },
  "gpt-5.4-nano": { inputUsdPer1M: 0.2, outputUsdPer1M: 1.25, source: "official-openai-pricing" },
  "gpt-5": { inputUsdPer1M: 1.25, outputUsdPer1M: 10.0, source: "official-openai-pricing" },
  "gpt-5-mini": { inputUsdPer1M: 0.25, outputUsdPer1M: 2.0, source: "official-openai-pricing" },
  "gpt-5-nano": { inputUsdPer1M: 0.05, outputUsdPer1M: 0.4, source: "official-openai-pricing" },
  "gpt-5-pro": { inputUsdPer1M: 15.0, outputUsdPer1M: 120.0, source: "official-openai-pricing" }
};

export function estimateTokenCost(metrics, latestThread, budgetConfig) {
  if (budgetConfig.usdPerMillionTokens) {
    const exactUsd = roundUsd((metrics.todayTokens / 1_000_000) * budgetConfig.usdPerMillionTokens);
    return {
      mode: "configured-flat-rate",
      estimatedCostTodayUsd: exactUsd,
      estimatedCostTodayUsdRange: { low: exactUsd, high: exactUsd },
      pricing: {
        source: "user-config",
        usdPerMillionTokens: budgetConfig.usdPerMillionTokens
      }
    };
  }

  const preset = resolvePricingPreset(latestThread?.model);
  if (!preset) {
    return {
      mode: "unavailable",
      estimatedCostTodayUsd: null,
      estimatedCostTodayUsdRange: null,
      pricing: null
    };
  }

  const low = roundUsd((metrics.todayTokens / 1_000_000) * preset.inputUsdPer1M);
  const high = roundUsd((metrics.todayTokens / 1_000_000) * preset.outputUsdPer1M);
  const midpoint = roundUsd((low + high) / 2);

  return {
    mode: "official-range-estimate",
    estimatedCostTodayUsd: midpoint,
    estimatedCostTodayUsdRange: { low, high },
    pricing: {
      source: preset.source,
      model: preset.model,
      inputUsdPer1M: preset.inputUsdPer1M,
      outputUsdPer1M: preset.outputUsdPer1M
    }
  };
}

function resolvePricingPreset(modelName = "") {
  const normalized = normalizeModelName(modelName);
  if (!normalized) return null;

  const direct = OPENAI_PRICING_PRESETS[normalized];
  if (direct) {
    return { model: normalized, ...direct };
  }

  for (const [key, value] of Object.entries(OPENAI_PRICING_PRESETS)) {
    if (normalized.startsWith(key)) {
      return { model: key, ...value };
    }
  }

  return null;
}

function normalizeModelName(modelName) {
  return `${modelName}`.trim().toLowerCase();
}

function roundUsd(value) {
  return Number(value.toFixed(4));
}
