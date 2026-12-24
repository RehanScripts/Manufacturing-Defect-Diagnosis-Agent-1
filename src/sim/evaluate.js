/**
 * Runs the agent on many simulated cases and compares its answer with the hidden fault.
 * Used by the Agent Evaluation page and by `npm run evaluate`.
 */
import { createRng } from "./rng.js";
import { CAUSES, MACHINES, MACHINE_IDS } from "./spec.js";
import { dominantCategory, isAlarm, simulateBatch } from "./plant.js";
import { observeBatch } from "./signals.js";
import { DIAGNOSTIC_CHECKS, measureCheck } from "./checks.js";
import { POLICY, posterior, rankChecks, ranked, wantsAnotherCheck } from "./inference.js";

export function drawAlarm(seed) {
  for (let attempt = 0; ; attempt += 1) {
    const rng = createRng("evaluation", seed, attempt);
    const machineId = rng.pick(MACHINE_IDS);
    const fault = {
      cause: rng.weighted(MACHINES[machineId].propensity),
      severity: rng.uniform(0.35, 1),
      direction: rng.pick([-1, 1]),
    };
    const batch = simulateBatch({ id: `E-${seed}`, machineId, fault, seed: `evaluation-${seed}-${attempt}`, at: null });
    if (isAlarm(batch)) return batch;
  }
}

const observations = (batch) =>
  Object.entries(observeBatch(batch))
    .filter(([, level]) => level)
    .map(([key, level]) => ({ key, level }));

/** Investigate one batch. `choose` picks the next check from the ranked list. */
export function investigate(batch, choose = (list) => list[0]) {
  const category = dominantCategory(batch);
  const seen = observations(batch);
  let p = posterior(category, seen);
  const first = ranked(p)[0];
  const done = [];
  const open = () => DIAGNOSTIC_CHECKS.map((c) => c.id).filter((id) => !done.includes(id));
  while (wantsAnotherCheck(p, done.length, open())) {
    const next = choose(rankChecks(p, open()));
    seen.push({ key: next.id, level: measureCheck(next.id, batch).level });
    done.push(next.id);
    p = posterior(category, seen);
  }
  const top = ranked(p)[0];
  return { category, truth: batch.fault.cause, first, answer: top.cause, confidence: top.probability, checks: done.length };
}

export function evaluateAgent(n, offset = 0) {
  const confusion = Object.fromEntries(CAUSES.map((t) => [t, Object.fromEntries(CAUSES.map((a) => [a, 0]))]));
  const bins = Array.from({ length: 5 }, (_, i) => ({ from: 0.5 + i * 0.1, to: 0.6 + i * 0.1, n: 0, confidence: 0, correct: 0 }));
  const tally = { n, evidenceOnly: 0, guided: 0, random: 0, checksGuided: 0, checksRandom: 0, approvable: 0, approvableCorrect: 0 };
  for (let i = 0; i < n; i += 1) {
    const batch = drawAlarm(offset + i);
    const guided = investigate(batch);
    const rng = createRng("random-policy", offset + i);
    const random = investigate(batch, (list) => rng.pick(list));
    const ok = guided.answer === guided.truth;
    confusion[guided.truth][guided.answer] += 1;
    tally.evidenceOnly += guided.first.cause === guided.truth;
    tally.guided += ok;
    tally.random += random.answer === random.truth;
    tally.checksGuided += guided.checks;
    tally.checksRandom += random.checks;
    // What a person could sign off: confident enough, and not "none of the modelled causes".
    if (guided.confidence >= POLICY.minimum && guided.answer !== CAUSES[CAUSES.length - 1]) {
      tally.approvable += 1;
      tally.approvableCorrect += ok;
    }
    const bin = bins.find((b) => guided.confidence >= b.from && (guided.confidence < b.to || b.to > 0.99));
    if (bin) {
      bin.n += 1;
      bin.confidence += guided.confidence;
      bin.correct += ok;
    }
  }
  return {
    n,
    accuracy: { evidenceOnly: tally.evidenceOnly / n, guided: tally.guided / n, random: tally.random / n },
    checks: { guided: tally.checksGuided / n, random: tally.checksRandom / n },
    escalated: 1 - tally.approvable / n,
    approvedAccuracy: tally.approvable ? tally.approvableCorrect / tally.approvable : 0,
    calibration: bins.map((b) => ({ ...b, confidence: b.n ? b.confidence / b.n : null, accuracy: b.n ? b.correct / b.n : null })),
    confusion,
  };
}
