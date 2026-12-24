/**
 * The starting history. It is not typed in: a few faults are planted, the line runs, and
 * the cases are worked through with the same functions the app uses.
 */
import {
  autoStep,
  createWorld,
  getCase,
  isLineAlarm,
  openCaseFromBatch,
  returnToInvestigation,
  runShift,
  setFault,
} from "./engine.js";
import { MACHINE_IDS } from "./spec.js";

export const DEFAULT_SEED = "pune-1";
const HOUR = 3600000;
const SHIFT = 12 * HOUR;

/** Shift number → fault planted on a machine, and how far its case is taken. */
const HISTORY = {
  2: { machine: "CNC-12", cause: "Tool Wear", severity: 0.8, until: "closed" },
  5: { machine: "CNC-11", cause: "Material Inconsistency", severity: 0.85, until: "closed" },
  8: { machine: "CNC-07", cause: "Fixture Misalignment", severity: 0.8, until: "closed" },
  13: { machine: "CNC-14", cause: "Coolant-Related Issue", severity: 0.85, until: "closed" },
  18: { machine: "CNC-12", cause: "Measurement Variation", severity: 0.9, until: "monitoring" },
  20: { machine: "CNC-11", cause: "Incorrect Machining Parameters", severity: 0.8, until: "diagnosis" },
  21: { machine: "CNC-07", cause: "Tool Wear", severity: 0.7, until: "evidence" },
};
const SHIFTS = 22;

function reached(item, until) {
  if (until === "closed") return item.status === "Closed";
  if (until === "monitoring") return item.monitoring.length >= 1;
  if (until === "diagnosis") return Boolean(item.diagnosis && !item.diagnosis.needsMore);
  return item.evidence.length > 0;
}

function work(state, caseId, until, start) {
  let next = state;
  let at = start;
  for (let i = 0; i < 80 && !reached(getCase(next, caseId), until); i += 1) {
    at += 0.4 * HOUR;
    const item = getCase(next, caseId);
    if (item.escalation) {
      next = returnToInvestigation(next, caseId, "Batch quarantined. Released back to the investigation.", at);
      continue;
    }
    const step = autoStep(next, caseId, at);
    if (!step) break;
    next = step.state;
  }
  return next;
}

export function createInitialState(now = Date.now(), seed = DEFAULT_SEED) {
  let state = createWorld(seed);
  const start = now - SHIFTS * SHIFT;
  const planned = {};
  for (let shift = 0; shift < SHIFTS; shift += 1) {
    const at = start + shift * SHIFT;
    const plan = HISTORY[shift];
    if (plan) {
      state = setFault(state, plan.machine, plan.cause, plan.severity);
      planned[plan.machine] = plan.until;
    }
    state = runShift(state, at, { faults: false });
    for (const id of MACHINE_IDS) {
      if (!planned[id] || !isLineAlarm(state, id)) continue;
      const opened = openCaseFromBatch(state, state.plant.batches.find((b) => b.plantId === id).id, at + 0.5 * HOUR);
      state = work(opened.state, opened.caseId, planned[id], at + 0.5 * HOUR);
      delete planned[id];
    }
  }
  return state;
}
