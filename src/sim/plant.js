/**
 * The simulated factory.
 *
 * A machine has at most one hidden fault. `sampleLatents` turns that into the machine's
 * true physical condition, `simulateBatch` machines the parts, inspects them and records
 * the noisy signals a real plant would log. The agent only ever sees `batch.signals` and
 * the measurements it asks for; `batch.latents` and `batch.fault` are the ground truth.
 */
import { createRng } from "./rng.js";
import { CAUSE_EFFECT, DEFECT_CATEGORIES, FEED_SETPOINT, UNMODELLED, ALARM_RATE } from "./spec.js";

const BASE_RATE = 0.008;
const FAULT_RATE = 0.17;

/**
 * Out of limits is not the same as being the cause. Each condition that is not at fault
 * still has a chance of being slightly off, which is what makes root-cause work hard.
 */
const DISTRACTOR_RATE = 0.16;

export function sampleLatents(fault, rng) {
  const s = fault?.severity ?? 0;
  const is = (cause) => fault?.cause === cause;
  const off = () => rng.chance(DISTRACTOR_RATE);
  return {
    toolWear: is("Tool Wear")
      ? 0.25 + 0.16 * s + rng.normal(0, 0.015)
      : off()
        ? rng.uniform(0.18, 0.29)
        : rng.uniform(0.04, 0.18),
    fixtureOffset: is("Fixture Misalignment")
      ? 0.022 + 0.06 * s + rng.normal(0, 0.003)
      : off()
        ? rng.uniform(0.014, 0.026)
        : Math.abs(rng.normal(0.008, 0.004)),
    feedDeviation: is("Incorrect Machining Parameters")
      ? (fault.direction ?? 1) * (0.18 + 0.16 * s + rng.normal(0, 0.012))
      : off()
        ? rng.pick([-1, 1]) * rng.uniform(0.1, 0.22)
        : rng.normal(0, 0.03),
    hardness: is("Material Inconsistency")
      ? 88 - 4 * s + rng.normal(0, 0.5)
      : off()
        ? rng.uniform(87.2, 89)
        : rng.normal(91.3, 1),
    coolant: is("Coolant-Related Issue")
      ? 7.7 - 2.6 * s + rng.normal(0, 0.2)
      : off()
        ? rng.uniform(7.2, 8.1)
        : rng.normal(9, 0.4),
    gaugeRR: is("Measurement Variation")
      ? 30 + 20 * s + rng.normal(0, 2)
      : off()
        ? rng.uniform(22, 33)
        : Math.max(4, rng.normal(14, 3.5)),
    handling: is(UNMODELLED),
  };
}

export function defectProbabilities(fault) {
  const effect = fault ? 0.5 + 0.5 * fault.severity : 0;
  return Object.fromEntries(
    DEFECT_CATEGORIES.map((category) => [
      category,
      BASE_RATE + (fault ? CAUSE_EFFECT[fault.cause][category] * FAULT_RATE * effect : 0),
    ])
  );
}

/** Bore diameter deviation (µm) of 24 parts sampled in production order. */
function boreSeries(fault, rng) {
  const n = 24;
  const s = fault?.severity ?? 0;
  const cause = fault?.cause;
  const progressive =
    (cause === "Tool Wear" && rng.chance(0.6)) || (cause === "Coolant-Related Issue" && rng.chance(0.3))
      ? 5 + 7 * s
      : rng.chance(0.1)
        ? 6
        : 0;
  const step =
    (cause === "Fixture Misalignment" && rng.chance(0.5)) ||
    (cause === "Incorrect Machining Parameters" && rng.chance(0.2))
      ? rng.pick([-1, 1]) * (5 + 5 * s)
      : rng.chance(0.08)
        ? rng.pick([-6, 6])
        : 0;
  const stepAt = rng.int(6, 17);
  const sd =
    (cause === "Measurement Variation" && rng.chance(0.65)) || (cause === "Material Inconsistency" && rng.chance(0.25))
      ? 4.5 + 3 * s
      : rng.chance(0.08)
        ? 4.6
        : 2;
  return Array.from({ length: n }, (_, i) =>
    Number((progressive * (i / (n - 1)) + (i >= stepAt ? step : 0) + rng.normal(0, sd)).toFixed(1))
  );
}

function recordSignals(fault, latents, rng, overrides) {
  const { toolWear, fixtureOffset, feedDeviation, hardness, coolant } = latents;
  const is = (cause) => fault?.cause === cause;
  const signals = {
    vibration:
      1.25 +
      (fixtureOffset > 0.02 ? 0.25 + 11 * (fixtureOffset - 0.02) : 0) +
      3.2 * Math.max(0, toolWear - 0.15) +
      1.2 * Math.abs(feedDeviation) +
      rng.normal(0, 0.34),
    spindleLoad:
      100 + 70 * Math.max(0, toolWear - 0.15) + 45 * feedDeviation + 1.2 * (hardness - 91.5) + rng.normal(0, 6),
    // Cycles past the planned tool change. Overdue is common even on healthy tools.
    toolOverdue: Math.round(
      is("Tool Wear") && rng.chance(0.62)
        ? rng.uniform(8, 70)
        : rng.chance(0.25)
          ? rng.uniform(4, 45)
          : rng.uniform(-160, 0)
    ),
    // The historian logs the commanded feed. A local operator override does not show up in it.
    feedTrace: (is("Incorrect Machining Parameters") && rng.chance(0.45) ? 0 : feedDeviation) + rng.normal(0, 0.035),
    // Weekly refractometer reading: often taken before the problem started.
    coolantLog:
      (is("Coolant-Related Issue") && rng.chance(0.45) ? rng.normal(8.8, 0.3) : coolant) -
      (rng.chance(0.12) ? rng.uniform(0.6, 1.6) : 0) +
      rng.normal(0, 0.25),
    // Supplier certificate: covers the lot, not the parts that were machined.
    hardnessCert:
      (is("Material Inconsistency") && rng.chance(0.6) ? rng.normal(90.5, 0.8) : hardness) + rng.normal(0, 0.6),
    boreSeries: boreSeries(fault, rng),
    gaugeStudyDays: Math.round(is("Measurement Variation") ? rng.uniform(180, 700) : rng.uniform(20, 430)),
    fixtureCalMonths: Math.round(is("Fixture Misalignment") ? rng.uniform(5, 20) : rng.uniform(1, 15)),
    ...overrides,
  };
  // Roughly one batch in twenty has no process trace on file.
  if (!("feedTraceMissing" in signals)) signals.feedTraceMissing = rng.chance(0.05);
  if (signals.feedTraceMissing) signals.feedTrace = null;
  return signals;
}

/**
 * Machine and inspect one batch.
 * @param {object} options.fault     hidden fault on the machine, or null
 * @param {object} options.overrides forces recorded signals; used by the demo scenarios
 */
export function simulateBatch({ id, machineId, fault = null, seed, at, overrides = {}, units }) {
  const rng = createRng("batch", seed, id, machineId);
  const inspected = units ?? rng.int(96, 124);
  const latents = sampleLatents(fault, rng);
  const p = defectProbabilities(fault);
  const defects = Object.fromEntries(DEFECT_CATEGORIES.map((c) => [c, 0]));
  let defective = 0;
  for (let unit = 0; unit < inspected; unit += 1) {
    let bad = false;
    for (const category of DEFECT_CATEGORIES) {
      if (rng.chance(p[category])) {
        defects[category] += 1;
        bad = true;
      }
    }
    if (bad) defective += 1;
  }
  const signals = recordSignals(fault, latents, rng, overrides);
  return { id, machineId, at, inspected, defective, defects, signals, latents, fault, seed };
}

export const dominantCategory = (batch) =>
  DEFECT_CATEGORIES.reduce((best, c) => (batch.defects[c] > batch.defects[best] ? c : best), DEFECT_CATEGORIES[0]);

export const categoryRate = (batch, category) => batch.defects[category] / batch.inspected;

export const isAlarm = (batch) => categoryRate(batch, dominantCategory(batch)) >= ALARM_RATE;

export const feedFromDeviation = (deviation) => FEED_SETPOINT * (1 + deviation);
