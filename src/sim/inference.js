/**
 * The agent's reasoning: a naive Bayes model over seven hypotheses, and an
 * expected-information-gain rule for choosing the next physical check.
 *
 * The probability tables come from `npm run calibrate` (model.json). They are learned
 * from simulated batches whose seeds are never used by the app, the tests or the evaluation.
 *
 * Nothing in this file may read `batch.fault` or `batch.latents`.
 */
import model from "./model.json" with { type: "json" };
import { CAUSES } from "./spec.js";
import { CHECK_LEVELS, DIAGNOSTIC_CHECKS } from "./checks.js";

/** Confidence thresholds, in one place because the UI, the policy and the README quote them. */
export const POLICY = {
  settled: 0.85, // enough to put a diagnosis forward without another check
  minimum: 0.55, // below this the engineer cannot approve the diagnosis
  minGain: 0.04, // bits; a check expected to tell us less than this is not worth running
  minChecks: 1, // no diagnosis on logs alone: at least one physical measurement
  maxChecks: 4,
};

const normalise = (scores) => {
  const total = Object.values(scores).reduce((s, v) => s + v, 0);
  return Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, v / total]));
};

export const priorFor = (category) => model.prior[category];

/** P(observation | cause). Observations: { key, level } or { key, factors: {cause: multiplier} }. */
export function likelihood(observation, cause) {
  if (observation.factors) return observation.factors[cause] ?? observation.factors.other ?? 1;
  return model.likelihood[observation.key][cause][observation.level];
}

export function posterior(category, observations) {
  const prior = priorFor(category);
  const log = Object.fromEntries(CAUSES.map((c) => [c, Math.log(prior[c])]));
  for (const o of observations) for (const c of CAUSES) log[c] += Math.log(likelihood(o, c));
  const top = Math.max(...Object.values(log));
  return normalise(Object.fromEntries(CAUSES.map((c) => [c, Math.exp(log[c] - top)])));
}

/**
 * How strongly one observation speaks for or against a cause: the likelihood ratio of
 * "this cause" to "any other cause", with the others weighted by their prior.
 */
export function likelihoodRatio(category, observation, cause) {
  const prior = priorFor(category);
  let other = 0;
  let mass = 0;
  for (const c of CAUSES) {
    if (c === cause) continue;
    other += prior[c] * likelihood(observation, c);
    mass += prior[c];
  }
  return likelihood(observation, cause) / (other / mass);
}

export function ranked(p) {
  return Object.entries(p)
    .map(([cause, probability]) => ({ cause, probability }))
    .sort((a, b) => b.probability - a.probability);
}

export const entropy = (p) => Object.values(p).reduce((s, v) => (v > 0 ? s - v * Math.log2(v) : s), 0);

/** Expected reduction in uncertainty (bits) from running a check, given the current posterior. */
export function expectedGain(p, checkId) {
  let expected = 0;
  for (const level of CHECK_LEVELS) {
    const joint = Object.fromEntries(CAUSES.map((c) => [c, p[c] * model.likelihood[checkId][c][level]]));
    const pLevel = Object.values(joint).reduce((s, v) => s + v, 0);
    if (pLevel > 0) expected += pLevel * entropy(normalise(joint));
  }
  return Math.max(0, entropy(p) - expected);
}

/** True when the agent should ask for another measurement before proposing a diagnosis. */
export function wantsAnotherCheck(p, completed, openIds) {
  if (!openIds.length || completed >= POLICY.maxChecks) return false;
  if (completed < POLICY.minChecks) return true;
  return ranked(p)[0].probability < POLICY.settled && rankChecks(p, openIds)[0].gain >= POLICY.minGain;
}

/** Checks still open, best first. Ties go to the quicker check. */
export function rankChecks(p, availableIds) {
  return DIAGNOSTIC_CHECKS.filter((c) => availableIds.includes(c.id))
    .map((c) => ({ id: c.id, gain: expectedGain(p, c.id), minutes: c.minutes }))
    .sort((a, b) => b.gain - a.gain || a.minutes - b.minutes);
}

export const modelMeta = model.meta;
