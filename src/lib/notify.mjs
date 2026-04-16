export function evaluateNotifications(snapshot, thresholds = [70, 90, 100]) {
  const rate = typeof snapshot.budget.tokenLimitRate === "number"
    ? snapshot.budget.tokenLimitRate * 100
    : typeof snapshot.budget.budgetRatio === "number"
      ? snapshot.budget.budgetRatio * 100
      : null;

  if (rate === null) {
    return {
      rate: null,
      breached: [],
      message: "Rate is unavailable. Set limit or budget configuration first."
    };
  }

  const breached = thresholds.filter((threshold) => rate >= threshold);
  return {
    rate,
    breached,
    message: breached.length > 0
      ? `Rate ${rate.toFixed(1)}% crossed: ${breached.join(", ")}`
      : `Rate ${rate.toFixed(1)}% is below all notify thresholds`
  };
}

export function renderNotification(result) {
  return `notify: ${result.message}`;
}
