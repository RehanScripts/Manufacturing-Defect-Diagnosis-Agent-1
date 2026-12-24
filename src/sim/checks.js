/**
 * The six physical checks the agent can ask for. Each one measures a single hidden
 * condition with a realistic instrument error and is occasionally masked (the part was
 * wiped, the fixture was re-seated before measuring) so no single check is infallible.
 */
import { createRng } from "./rng.js";
import { sampleLatents } from "./plant.js";
import { FEED_SETPOINT, LIMITS } from "./spec.js";

export const CHECK_LEVELS = ["within limit", "borderline", "outside limit"];
const MASK_RATE = 0.05;

export const OUTCOME_LABEL = {
  "outside limit": "Supports hypothesis",
  "within limit": "Contradicts hypothesis",
  borderline: "Inconclusive",
};
export const OUTCOME_LEVEL = Object.fromEntries(Object.entries(OUTCOME_LABEL).map(([k, v]) => [v, k]));

const above = (limit) => (v) => (v > limit ? "outside limit" : v > limit * 0.82 ? "borderline" : "within limit");

export const DIAGNOSTIC_CHECKS = [
  {
    id: "CHK-01",
    name: "Inspect Tool Geometry",
    target: "Tool Wear",
    purpose: "Measure flank wear and edge condition to confirm or exclude tool wear.",
    expected: "Flank wear against the 0.25 mm replacement limit.",
    equipment: "Tool room optical comparator",
    engineer: "M. Fernandes",
    minutes: 45,
    source: "Maintenance Records",
    measure: (l, rng) => l.toolWear + rng.normal(0, 0.015),
    classify: above(LIMITS.toolWear),
    format: (v) => `Flank wear measured at ${v.toFixed(2)} mm against the 0.25 mm replacement limit.`,
  },
  {
    id: "CHK-02",
    name: "Inspect Fixture Alignment",
    target: "Fixture Misalignment",
    purpose: "Sweep the locating face to detect a geometric offset in the workholding.",
    expected: "Total indicator reading against the 0.02 mm alignment limit.",
    equipment: "Dial indicator with magnetic base",
    engineer: "R. Deshmukh",
    minutes: 30,
    source: "Machine Logs",
    measure: (l, rng) => Math.abs(l.fixtureOffset + rng.normal(0, 0.003)),
    classify: above(LIMITS.fixtureOffset),
    format: (v) => `Fixture offset of ${v.toFixed(3)} mm on the locating face (limit 0.020 mm).`,
  },
  {
    id: "CHK-03",
    name: "Verify Actual Feed Rate",
    target: "Incorrect Machining Parameters",
    purpose: "Time the cut at the spindle, which also catches local overrides the historian never logs.",
    expected: "Measured feed against the 0.12–0.18 mm/rev window.",
    equipment: "Handheld tachometer and program export",
    engineer: "P. Joshi",
    minutes: 20,
    source: "Production Records",
    measure: (l, rng) => l.feedDeviation + rng.normal(0, 0.012),
    classify: (v) => above(LIMITS.feedDeviation)(Math.abs(v)),
    format: (v) => `Actual feed ${(FEED_SETPOINT * (1 + v)).toFixed(3)} mm/rev against the 0.12–0.18 mm/rev window.`,
  },
  {
    id: "CHK-04",
    name: "Measure Coolant Concentration",
    target: "Coolant-Related Issue",
    purpose: "Take a fresh reading at the nozzle instead of relying on the weekly log.",
    expected: "Refractometer reading against the 8–10% specification.",
    equipment: "Refractometer",
    engineer: "S. Iyer",
    minutes: 15,
    source: "Machine Logs",
    measure: (l, rng) => l.coolant + rng.normal(0, 0.18),
    classify: (v) => (v < 7.6 ? "outside limit" : v < LIMITS.coolantMin ? "borderline" : "within limit"),
    format: (v) => `Coolant concentration ${v.toFixed(1)}% at the nozzle against the 8–10% specification.`,
  },
  {
    id: "CHK-05",
    name: "Perform Material Hardness Test",
    target: "Material Inconsistency",
    purpose: "Test retained coupons directly; the supplier certificate only covers the lot.",
    expected: "Hardness against the 88–95 HRB specification.",
    equipment: "Rockwell hardness tester",
    engineer: "A. Kulkarni",
    minutes: 60,
    source: "Material Reports",
    measure: (l, rng) => l.hardness + rng.normal(0, 0.5),
    classify: (v) => (v < 87.6 ? "outside limit" : v < 88.6 ? "borderline" : "within limit"),
    format: (v) => `Coupon hardness ${v.toFixed(1)} HRB against the 88–95 HRB specification.`,
  },
  {
    id: "CHK-06",
    name: "Run Gauge R&R Study",
    target: "Measurement Variation",
    purpose: "Re-measure a controlled sample to see whether the gauge, not the process, creates the defects.",
    expected: "Repeatability and reproducibility below 30% of tolerance.",
    equipment: "Inspection station and reference masters",
    engineer: "A. Kulkarni",
    minutes: 90,
    source: "Quality Procedures",
    measure: (l, rng) => Math.max(3, l.gaugeRR + rng.normal(0, 2)),
    classify: above(LIMITS.gaugeRR),
    format: (v) => `Gauge R&R at ${v.toFixed(0)}% of tolerance (limit 30%).`,
  },
];

export const getCheck = (id) => DIAGNOSTIC_CHECKS.find((c) => c.id === id) || null;

/** Take the measurement on the real (hidden) condition of the batch. */
export function measureCheck(checkId, batch, attempt = 0) {
  const check = getCheck(checkId);
  const rng = createRng("check", checkId, batch.seed, batch.id, batch.machineId, attempt);
  const latents = rng.chance(MASK_RATE) ? sampleLatents(null, rng) : batch.latents;
  const value = check.measure(latents, rng);
  const level = check.classify(value);
  return { value, level, outcome: OUTCOME_LABEL[level], finding: check.format(value) };
}
