import { readRuntimeBudget, readRuntimePreferences } from "./config.mjs";
import { readProviderSnapshot, getProviderChoices } from "./providers/index.mjs";
import { computeStatus } from "./status.mjs";
import { decorateStatus } from "./themes.mjs";
import { estimateTokenCost } from "./pricing.mjs";

export function buildSnapshot(providerName = "auto", options = {}) {
  const usage = readProviderSnapshot(providerName);
  const budgetConfig = readRuntimeBudget();
  const preferences = readRuntimePreferences();
  const theme = options.theme || preferences.theme;
  const costEstimate = estimateTokenCost(usage.metrics, usage.latestThread, budgetConfig);
  const tokenLimitRate = budgetConfig.dailyTokenLimit
    ? usage.metrics.todayTokens / budgetConfig.dailyTokenLimit
    : null;
  const budgetRatio = costEstimate.estimatedCostTodayUsd !== null && budgetConfig.dailyBudgetUsd
    ? costEstimate.estimatedCostTodayUsd / budgetConfig.dailyBudgetUsd
    : null;

  const status = computeStatus({
    todayTokens: usage.metrics.todayTokens,
    lastHourTokens: usage.metrics.lastHourTokens,
    todayMessages: usage.metrics.todayMessages,
    lastHourMessages: usage.metrics.lastHourMessages,
    activeThreads: usage.metrics.activeThreads,
    tokenLimitRate,
    budgetRatio
  });

  return {
    provider: usage.provider,
    generatedAt: usage.generatedAt,
    sourceLabel: usage.sourceLabel,
    homePath: usage.homePath,
    theme,
    metrics: {
      ...usage.metrics,
      estimatedCostTodayUsd: costEstimate.estimatedCostTodayUsd,
      estimatedCostTodayUsdRange: costEstimate.estimatedCostTodayUsdRange
    },
    budget: {
      ...budgetConfig,
      tokenLimitRate,
      budgetRatio,
      pricing: costEstimate.pricing,
      pricingMode: costEstimate.mode
    },
    preferences,
    latestThread: usage.latestThread,
    status: decorateStatus(status, theme, `${usage.generatedAt}:${usage.metrics.todayTokens}`)
  };
}

export { getProviderChoices };
