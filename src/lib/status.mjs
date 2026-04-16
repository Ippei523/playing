import { FACES, MOOD_LINES } from "./constants.mjs";

export function computeStatus(input) {
  const primaryRatio = selectPrimaryRatio(input);
  if (primaryRatio !== null) {
    const stress = ratioToStress(primaryRatio);
    return makeStatus(moodFromRatio(primaryRatio), stress);
  }

  let stress = 0;

  stress += Math.min(input.todayTokens / 120000, 45);
  stress += Math.min(input.lastHourTokens / 50000, 30);
  stress += Math.min(input.todayMessages * 1.8, 15);
  stress += Math.min(input.lastHourMessages * 2.5, 10);
  stress += Math.min(input.activeThreads * 8, 16);

  if (typeof input.budgetRatio === "number") {
    if (input.budgetRatio >= 1.5) stress += 30;
    else if (input.budgetRatio >= 1.0) stress += 18;
    else if (input.budgetRatio >= 0.7) stress += 8;
  }

  const clampedStress = Math.max(0, Math.min(100, Math.round(stress)));
  if (clampedStress >= 85) {
    return makeStatus("broke", clampedStress);
  }
  if (clampedStress >= 60) {
    return makeStatus("strained", clampedStress);
  }
  if (clampedStress >= 30) {
    return makeStatus("focused", clampedStress);
  }
  return makeStatus("calm", clampedStress);
}

function makeStatus(mood, stress) {
  return {
    mood,
    stress,
    face: FACES[mood],
    line: MOOD_LINES[mood]
  };
}

function selectPrimaryRatio(input) {
  if (typeof input.tokenLimitRate === "number") {
    return input.tokenLimitRate;
  }
  if (typeof input.budgetRatio === "number") {
    return input.budgetRatio;
  }
  return null;
}

function moodFromRatio(ratio) {
  if (ratio >= 0.9) return "broke";
  if (ratio >= 0.7) return "strained";
  if (ratio >= 0.4) return "focused";
  return "calm";
}

function ratioToStress(ratio) {
  return Math.max(0, Math.min(100, Math.round(ratio * 100)));
}
