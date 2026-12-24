/**
 * Turns raw measurements into the discrete levels the agent reasons over.
 * One entry per signal; `levels` lists every value `classify` can return.
 */
import { LIMITS } from "./spec.js";

const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
const sse = (list, fit) => list.reduce((s, v, i) => s + (v - fit(i)) ** 2, 0);

/** Classify a bore series as stable, drifting, stepped or scattered from the numbers alone. */
export function classifySeries(series) {
  const n = series.length;
  const xm = (n - 1) / 2;
  const ym = mean(series);
  const sxx = series.reduce((s, _, i) => s + (i - xm) ** 2, 0);
  const slope = series.reduce((s, v, i) => s + (i - xm) * (v - ym), 0) / sxx;
  const flat = sse(series, () => ym);
  const line = sse(series, (i) => ym + slope * (i - xm));
  let step = Infinity;
  let jump = 0;
  for (let k = 4; k <= n - 4; k += 1) {
    const a = mean(series.slice(0, k));
    const b = mean(series.slice(k));
    const e = sse(series, (i) => (i < k ? a : b));
    if (e < step) {
      step = e;
      jump = b - a;
    }
  }
  const best = Math.min(line, step);
  const sd = Math.sqrt(best / (n - 2));
  const explained = flat > 0 ? 1 - best / flat : 0;
  const range = slope * (n - 1);
  if (sd > 3.6) return { level: "scatter", sd, change: 0 };
  if (explained > 0.45 && Math.max(Math.abs(range), Math.abs(jump)) > 4) {
    return line <= step ? { level: "drift", sd, change: range } : { level: "step", sd, change: jump };
  }
  return { level: "stable", sd, change: 0 };
}

export const SIGNALS = {
  machine: { levels: ["CNC-07", "CNC-11", "CNC-12", "CNC-14"] },
  vibration: {
    levels: ["normal", "elevated", "high"],
    classify: (v) => (v > 2.2 ? "high" : v > 1.75 ? "elevated" : "normal"),
  },
  spindleLoad: {
    levels: ["low", "normal", "high"],
    classify: (v) => (v > 108 ? "high" : v < 93 ? "low" : "normal"),
  },
  toolOverdue: {
    levels: ["on schedule", "overdue", "well overdue"],
    classify: (v) => (v > 30 ? "well overdue" : v > 0 ? "overdue" : "on schedule"),
  },
  feedTrace: {
    levels: ["inside window", "near edge", "outside window"],
    classify: (v) => {
      const d = Math.abs(v);
      return d > LIMITS.feedDeviation ? "outside window" : d > 0.12 ? "near edge" : "inside window";
    },
  },
  coolantLog: {
    levels: ["in specification", "slightly low", "low"],
    classify: (v) => (v < 7 ? "low" : v < LIMITS.coolantMin ? "slightly low" : "in specification"),
  },
  hardnessCert: {
    levels: ["in specification", "borderline", "out of specification"],
    classify: (v) => (v < LIMITS.hardnessMin ? "out of specification" : v < 89.2 ? "borderline" : "in specification"),
  },
  boreSeries: {
    levels: ["stable", "drift", "step", "scatter"],
    classify: (v) => classifySeries(v).level,
  },
  gaugeStudyDays: {
    levels: ["current", "overdue"],
    classify: (v) => (v > 365 ? "overdue" : "current"),
  },
  fixtureCalMonths: {
    levels: ["current", "overdue"],
    classify: (v) => (v > 12 ? "overdue" : "current"),
  },
};

export const EVIDENCE_SIGNALS = Object.keys(SIGNALS);

/** Observed level of every signal recorded for a batch (null when the record is missing). */
export function observeBatch(batch) {
  const out = { machine: batch.machineId };
  for (const key of EVIDENCE_SIGNALS) {
    if (key === "machine") continue;
    const value = batch.signals[key];
    out[key] = value === null || value === undefined ? null : SIGNALS[key].classify(value);
  }
  return out;
}
