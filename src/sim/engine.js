/**
 * The investigation workflow as pure functions: (state, ...args) => new state.
 *
 * The UI, the demo data, the auto-run button and the tests all call these same functions,
 * so what the tests check is what the app does. A step that is not allowed in the current
 * situation returns the state unchanged.
 */
import { createRng } from "./rng.js";
import {
  AGENT,
  ALARM_RATE,
  CATEGORY_COLORS,
  COMPONENT,
  DEFECT_CATEGORIES,
  MACHINES,
  MACHINE_IDS,
  SENIOR_ENGINEER,
  UNMODELLED,
} from "./spec.js";
import { categoryRate, dominantCategory, isAlarm, simulateBatch } from "./plant.js";
import { DIAGNOSTIC_CHECKS, OUTCOME_LEVEL, getCheck, measureCheck } from "./checks.js";
import { POLICY, likelihoodRatio, posterior, priorFor, rankChecks, ranked, wantsAnotherCheck } from "./inference.js";
import { buildEvidence } from "./evidence.js";
import { assessEffectiveness, draftActions, isDone } from "./actions.js";
import { CAUSE_INFO } from "./knowledge.js";
import { renderInspection } from "./image.js";
import { inspectAgainstTemplate } from "./vision.js";

export const STATE_VERSION = 1;
export const MONITORING_BATCHES = 3;
const FAULT_ARRIVAL = 0.09;
const KEEP_BATCHES = 240;

const iso = (now) => new Date(now).toISOString();
const pct = (v) => Math.round(v * 100);
/** Never show certainty: a posterior of 0.998 is displayed as 99%, not 100%. */
const shown = (probability) => Math.min(99, pct(probability));
/** Lower case for use inside a sentence, keeping codes such as CNC-07 and R&R intact. */
const lower = (text) => text.toLowerCase().replace(/\b(cnc-\d+|r&r)\b/g, (code) => code.toUpperCase());

/* ------------------------------------------------------------------ */
/*  State helpers                                                      */
/* ------------------------------------------------------------------ */

export const getCase = (state, caseId) => state.cases.find((c) => c.id === caseId) || null;
export const getBatch = (state, batchId, plantId) =>
  state.plant.batches.find((b) => b.id === batchId && (!plantId || b.plantId === plantId)) || null;
export const openCaseOn = (state, plantId) =>
  state.cases.find((c) => c.plantId === plantId && c.status !== "Closed") || null;

function patchCase(state, caseId, patch, now) {
  return {
    ...state,
    cases: state.cases.map((c) => (c.id === caseId ? { ...c, ...patch, updatedAt: iso(now) } : c)),
  };
}

const patchMachine = (state, plantId, patch) => ({
  ...state,
  plant: {
    ...state.plant,
    machines: { ...state.plant.machines, [plantId]: { ...state.plant.machines[plantId], ...patch } },
  },
});

/** Every event goes to the audit trail and, if it belongs to a case, to that case's timeline. */
function log(state, { caseId = null, title, detail, actor = AGENT, status = "Completed" }, now) {
  const at = iso(now);
  const human = actor !== AGENT && actor !== "Simulator";
  const serial = state.auditSerial + 1;
  const next = {
    ...state,
    auditSerial: serial,
    audit: [
      { id: `AUD-${String(serial).padStart(4, "0")}`, at, action: title, actor, actorType: human ? "Human" : "Agent", caseId, description: detail, status },
      ...state.audit,
    ],
  };
  if (!caseId) return next;
  return {
    ...next,
    cases: next.cases.map((c) =>
      c.id === caseId ? { ...c, timeline: [...c.timeline, { at, title, detail, actor, kind: human ? "human" : "agent" }] } : c
    ),
  };
}

/* ------------------------------------------------------------------ */
/*  Plant                                                              */
/* ------------------------------------------------------------------ */

const newMachine = (id, machineId, extra = {}) => ({ id, machineId, sandbox: false, fault: null, runs: 0, ...extra });

export function createWorld(seed) {
  return {
    version: STATE_VERSION,
    seed: String(seed),
    auditSerial: 0,
    plant: {
      machines: Object.fromEntries(MACHINE_IDS.map((id) => [id, newMachine(id, id)])),
      batches: [],
      nextBatch: 180,
    },
    cases: [],
    audit: [],
    readNotifications: [],
  };
}

export function setFault(state, plantId, cause, severity = 0.75) {
  const rng = createRng("fault", state.seed, plantId, state.plant.machines[plantId].runs);
  return patchMachine(state, plantId, { fault: cause ? { cause, severity, direction: rng.pick([-1, 1]) } : null });
}

export function runBatch(state, plantId, now, { id, overrides, seedTag = "" } = {}) {
  const machine = state.plant.machines[plantId];
  const batchId = id ?? `B-${state.plant.nextBatch}`;
  const batch = {
    ...simulateBatch({
      id: batchId,
      machineId: machine.machineId,
      fault: machine.fault,
      seed: `${machine.seed ?? state.seed}-${plantId}-${machine.runs}${seedTag}`,
      at: iso(now),
      overrides,
    }),
    plantId,
    sandbox: machine.sandbox,
  };
  const next = patchMachine(state, plantId, { runs: machine.runs + 1 });
  return {
    batch,
    state: {
      ...next,
      plant: {
        ...next.plant,
        nextBatch: id ? next.plant.nextBatch : next.plant.nextBatch + 1,
        // Batches that belong to a case are kept however old they are.
        batches: trimBatches([batch, ...next.plant.batches], state.cases),
      },
    },
  };
}

function trimBatches(batches, cases) {
  if (batches.length <= KEEP_BATCHES) return batches;
  const used = new Set(cases.flatMap((c) => [c.batchId, ...c.monitoring.map((m) => m.batchId)]));
  return batches.filter((b, i) => i < KEEP_BATCHES || used.has(b.id));
}

/** One production shift. Machines with an open investigation are on hold and do not run. */
export function runShift(state, now, { faults = true } = {}) {
  let next = state;
  for (const id of MACHINE_IDS) {
    if (openCaseOn(next, id)) continue;
    const machine = next.plant.machines[id];
    const rng = createRng("arrival", next.seed, id, machine.runs);
    if (faults && !machine.fault && rng.chance(FAULT_ARRIVAL)) {
      next = patchMachine(next, id, {
        fault: { cause: rng.weighted(MACHINES[id].propensity), severity: rng.uniform(0.35, 1), direction: rng.pick([-1, 1]) },
      });
    }
    const run = runBatch(next, id, now);
    next = run.state;
    if (isAlarm(run.batch)) {
      const category = dominantCategory(run.batch);
      next = log(
        next,
        {
          title: "Quality alarm raised",
          detail: `${category} on ${id}: ${run.batch.defects[category]} of ${run.batch.inspected} units in batch ${run.batch.id} (alarm at ${pct(ALARM_RATE)}%).`,
          status: "Alarm",
        },
        now
      );
    }
  }
  return next;
}

export function latestBatch(state, plantId) {
  return state.plant.batches.find((b) => b.plantId === plantId) || null;
}

export const isLineAlarm = (state, plantId) => machineStatus(state, plantId).label === "Alarm";

export function machineStatus(state, plantId) {
  const open = openCaseOn(state, plantId);
  if (open) return { label: "On hold", caseId: open.id };
  const batch = latestBatch(state, plantId);
  if (!batch) return { label: "Idle" };
  return isAlarm(batch) ? { label: "Alarm", batch } : { label: "Running" };
}

/* ------------------------------------------------------------------ */
/*  Opening a case                                                     */
/* ------------------------------------------------------------------ */

function nextCaseId(state, now) {
  // Scenario cases end in a letter and do not take part in the numbering.
  const max = state.cases.reduce((m, c) => Math.max(m, Number(c.id.split("-").pop()) || 0), 100);
  return `MQI-${new Date(now).getFullYear()}-${String(max + 1).padStart(4, "0")}`;
}

function newCase(state, data, now) {
  const at = iso(now);
  const id = data.id ?? nextCaseId(state, now);
  return {
    id,
    component: COMPONENT,
    componentId: data.componentId || "PMH-88213",
    batchId: data.batchId,
    machineId: data.machineId,
    plantId: data.plantId ?? `SBX-${id}`,
    sandbox: data.sandbox ?? false,
    line: MACHINES[data.machineId].line,
    inspectedAt: data.inspectedAt || at,
    defectCategory: data.defectCategory,
    severity: data.severity || "Medium",
    description: data.description || "",
    inspector: data.inspector || "A. Kulkarni",
    engineer: data.engineer || MACHINES[data.machineId].engineer,
    status: data.draft ? "Draft" : "Under Investigation",
    stage: data.draft ? 1 : 2,
    image: data.image ?? null,
    faultSetup: data.faultSetup ?? "random",
    // Only the prepared scenarios set these two: fixed records and a fixed random seed.
    overrides: {},
    simSeed: null,
    scenario: null,
    vision: null,
    evidence: [],
    evidenceReviews: {},
    hypotheses: [],
    checks: DIAGNOSTIC_CHECKS.map((c) => ({ id: c.id, status: "available", result: null })),
    recommended: null,
    diagnosis: null,
    diagnosisReview: null,
    previousHypotheses: null,
    findings: [], // observations that are neither records nor checks: failed fixes, rejections
    actions: [],
    actionsApproved: false,
    actionsRejectedReason: null,
    monitoring: [],
    effectiveness: null,
    attempts: [],
    escalation: null,
    acknowledged: [],
    timeline: [],
    createdAt: at,
    updatedAt: at,
    closedAt: null,
  };
}

const reportFields = (form) => ({
  componentId: form.componentId?.trim(),
  batchId: form.batchId?.trim(),
  machineId: form.machineId,
  line: MACHINES[form.machineId].line,
  engineer: MACHINES[form.machineId].engineer,
  inspectedAt: form.inspectedAt,
  defectCategory: form.defectCategory,
  severity: form.severity,
  description: form.description,
  inspector: form.inspector,
  image: form.image,
  faultSetup: form.faultSetup ?? "random",
});

/** A case typed in by hand. It gets its own copy of the machine so it cannot disturb the line. */
export function createCase(state, form, now, { draft = false } = {}) {
  const item = newCase(state, { ...reportFields(form), sandbox: true, draft }, now);
  let next = { ...state, cases: [item, ...state.cases] };
  next = log(
    next,
    {
      caseId: item.id,
      title: draft ? "Draft saved" : "Case created",
      detail: `${item.defectCategory} reported on ${item.componentId}, batch ${item.batchId}, ${item.machineId}.`,
      actor: item.inspector,
    },
    now
  );
  return { state: next, caseId: item.id };
}

/** The report can change until evidence has been collected for it. */
export const reportLocked = (item) => item.evidence.length > 0 || !item.sandbox;

export function updateReport(state, caseId, form, now, { draft = false } = {}) {
  const item = getCase(state, caseId);
  if (!item || reportLocked(item)) return state;
  const wasDraft = item.status === "Draft";
  const next = patchCase(
    state,
    caseId,
    { ...reportFields(form), vision: null, status: draft ? "Draft" : "Under Investigation", stage: draft ? 1 : 2 },
    now
  );
  return log(
    next,
    {
      caseId,
      title: draft ? "Draft saved" : wasDraft ? "Case created" : "Report updated",
      detail: `${form.defectCategory} on ${form.componentId}, batch ${form.batchId}, ${form.machineId}.`,
      actor: form.inspector,
    },
    now
  );
}

export function deleteDraft(state, caseId, now) {
  const item = getCase(state, caseId);
  if (item?.status !== "Draft") return state;
  const next = { ...state, cases: state.cases.filter((c) => c.id !== caseId) };
  return log(next, { title: "Draft deleted", detail: `${caseId} was deleted before the investigation started.`, actor: item.inspector }, now);
}

const severityFor = (category, rate) =>
  category === "Surface Cracks" ? "Critical" : rate > 0.13 ? "High" : rate > 0.08 ? "Medium" : "Low";

/** A case opened from an alarm on the production line. */
export function openCaseFromBatch(state, batchId, now) {
  const batch = state.plant.batches.find((b) => b.id === batchId && !b.sandbox);
  if (!batch || openCaseOn(state, batch.plantId)) return { state, caseId: null };
  const category = dominantCategory(batch);
  const rate = categoryRate(batch, category);
  const rng = createRng("case", batch.seed, batch.id);
  const item = newCase(
    state,
    {
      batchId: batch.id,
      machineId: batch.machineId,
      plantId: batch.plantId,
      sandbox: false,
      componentId: `PMH-${rng.int(88100, 88999)}`,
      defectCategory: category,
      severity: severityFor(category, rate),
      inspectedAt: batch.at,
      description: `Automatic inspection found ${lower(category)} on ${batch.defects[category]} of ${batch.inspected} units (${(rate * 100).toFixed(1)}%) in batch ${batch.id}.`,
      image: { kind: "simulated", seed: `${batch.seed}-${batch.id}`, category, severity: rng.uniform(0.35, 1) },
    },
    now
  );
  let next = { ...state, cases: [item, ...state.cases] };
  next = log(next, { caseId: item.id, title: "Case created", detail: `Opened from the quality alarm on ${batch.machineId}. ${item.description}`, actor: item.engineer }, now);
  return { state: next, caseId: item.id };
}

/* ------------------------------------------------------------------ */
/*  Step 2: visual inspection                                          */
/* ------------------------------------------------------------------ */

export const analyzeSimulatedImage = (image) => inspectAgainstTemplate(renderInspection(image));

export function recordVision(state, caseId, vision, now) {
  const item = getCase(state, caseId);
  if (!item || item.status === "Draft") return state;
  const next = patchCase(state, caseId, { vision, stage: Math.max(item.stage, 2) }, now);
  const detail = vision.category
    ? `${vision.category} detected, confidence ${pct(vision.confidence)}%.${vision.category === item.defectCategory ? " Agrees with the report." : ` The report says ${lower(item.defectCategory)}.`}`
    : "No defect found in the image. The reported category is kept.";
  return log(next, { caseId, title: "Image analysis completed", detail }, now);
}

/** Below this the detector's opinion is only shown, never offered as a correction. */
export const VISION_TRUST = 0.6;
export const visionDisagrees = (item) =>
  Boolean(item.vision?.category && item.vision.category !== item.defectCategory && item.vision.confidence >= VISION_TRUST);

export function applyDetectedCategory(state, caseId, now) {
  const item = getCase(state, caseId);
  if (!item || reportLocked(item) || !visionDisagrees(item)) return state;
  const next = patchCase(state, caseId, { defectCategory: item.vision.category }, now);
  return log(
    next,
    { caseId, title: "Defect category corrected", detail: `Changed from ${lower(item.defectCategory)} to ${lower(item.vision.category)} after the image analysis.`, actor: item.engineer },
    now
  );
}

/* ------------------------------------------------------------------ */
/*  Step 3: evidence                                                   */
/* ------------------------------------------------------------------ */

/**
 * Build the batch behind a hand-made case: pick the hidden fault, then run production
 * until the reported defect is the one that raises the alarm.
 */
function prepareSandbox(state, item, now) {
  const { plantId, machineId, defectCategory, faultSetup } = item;
  let next = {
    ...state,
    plant: { ...state.plant, machines: { ...state.plant.machines, [plantId]: newMachine(plantId, machineId, { sandbox: true, seed: item.simSeed }) } },
  };
  const rng = createRng("sandbox", state.seed, item.id, machineId, defectCategory, faultSetup?.cause ?? faultSetup);
  const fixed = typeof faultSetup === "object" ? faultSetup : null;
  const cause = fixed?.cause ?? (faultSetup === "random" ? rng.weighted(priorFor(defectCategory)) : faultSetup);
  next = patchMachine(next, plantId, {
    fault: { cause, severity: fixed?.severity ?? rng.uniform(0.45, 1), direction: fixed?.direction ?? rng.pick([-1, 1]) },
  });
  let run;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    run = runBatch(next, plantId, now, { id: item.batchId, overrides: item.overrides, seedTag: `-${attempt}` });
    if (isAlarm(run.batch) && dominantCategory(run.batch) === defectCategory) return run.state;
  }
  // This cause almost never produces this defect. Take the last batch and make the report true.
  const batch = { ...run.batch, defects: { ...run.batch.defects } };
  const needed = Math.max(Math.ceil(batch.inspected * ALARM_RATE), ...DEFECT_CATEGORIES.map((c) => batch.defects[c] + 1));
  batch.defects[defectCategory] = needed;
  batch.defective = Math.max(batch.defective, needed);
  return { ...run.state, plant: { ...run.state.plant, batches: [batch, ...run.state.plant.batches.slice(1)] } };
}

export function retrieveEvidence(state, caseId, now) {
  const before = getCase(state, caseId);
  if (!before || !before.vision || before.evidence.length) return state;
  let next = before.sandbox ? prepareSandbox(state, before, now) : state;
  const batch = getBatch(next, before.batchId, before.plantId);
  const related = state.cases.filter(
    (c) => c.id !== caseId && c.status === "Closed" && c.machineId === before.machineId && c.defectCategory === before.defectCategory
  );
  const evidence = buildEvidence(batch, before.defectCategory, iso(now), related);
  next = patchCase(next, caseId, { evidence, stage: Math.max(before.stage, 3) }, now);
  const missing = evidence.filter((e) => e.status === "Missing");
  next = log(
    next,
    {
      caseId,
      title: "Evidence retrieved",
      detail: `${evidence.length - missing.length} records from ${new Set(evidence.map((e) => e.sourceType)).size} source types${missing.length ? `; missing: ${missing.map((e) => lower(e.name)).join(", ")}` : ""}.`,
    },
    now
  );
  if (missing.length) {
    next = escalate(
      next,
      caseId,
      {
        rule: "missing-records",
        reason: "Missing production records",
        detail: `${missing.map((e) => e.finding).join(" ")} An engineer must decide whether to continue without it.`,
        evidence: missing.map((e) => e.id),
      },
      now
    );
  }
  return next;
}

/** Exclude a record from the reasoning, or put it back. Scores update straight away. */
export function setEvidenceExcluded(state, caseId, evidenceId, excluded, now) {
  const item = getCase(state, caseId);
  if (!item || diagnosisLocked(item) || !item.evidence.some((e) => e.id === evidenceId)) return state;
  let next = patchCase(state, caseId, { evidenceReviews: { ...item.evidenceReviews, [evidenceId]: excluded ? "Excluded" : "Included" } }, now);
  if (item.hypotheses.length) next = rescore(next, caseId, now);
  return log(
    next,
    { caseId, title: "Evidence reviewed", detail: `${evidenceId} ${excluded ? "excluded from" : "returned to"} the assessment.`, actor: item.engineer },
    now
  );
}

const diagnosisLocked = (item) => item.diagnosisReview?.state === "approved";

/* ------------------------------------------------------------------ */
/*  Step 4: hypotheses                                                 */
/* ------------------------------------------------------------------ */

/** Everything the agent has observed so far. This is its only view of the case. */
export function observationsOf(item) {
  const records = item.evidence
    .filter((e) => e.key && e.level && item.evidenceReviews[e.id] !== "Excluded")
    .map((e) => ({ key: e.key, level: e.level, id: e.id, label: e.name }));
  const checks = item.checks
    .filter((c) => c.status === "completed")
    .map((c) => ({ key: c.id, level: c.result.level, id: c.id, label: getCheck(c.id).name }));
  const findings = item.findings.map((f) => ({ key: f.id, factors: f.factors, id: f.id, label: f.label }));
  return [...records, ...checks, ...findings];
}

export function scoreHypotheses(item) {
  const observations = observationsOf(item);
  const p = posterior(item.defectCategory, observations);
  const hypotheses = ranked(p).map(({ cause, probability }) => {
    const pulls = observations
      .map((o) => ({ id: o.id, label: o.label, ratio: likelihoodRatio(item.defectCategory, o, cause) }))
      .sort((a, b) => Math.abs(Math.log(b.ratio)) - Math.abs(Math.log(a.ratio)));
    const check = DIAGNOSTIC_CHECKS.find((c) => c.target === cause);
    const pending = check && item.checks.find((c) => c.id === check.id).status !== "completed";
    return {
      name: cause,
      probability,
      confidence: shown(probability),
      supporting: pulls.filter((x) => x.ratio >= 1.5),
      contradicting: pulls.filter((x) => x.ratio <= 1 / 1.5),
      missing: pending ? [`${check.name} (${check.id})`] : [],
      ...CAUSE_INFO[cause],
    };
  });
  return { p, hypotheses };
}

const openChecks = (item) => item.checks.filter((c) => c.status === "available").map((c) => c.id);

/** Recompute hypotheses, the recommended check and (once a check has run) the diagnosis. */
function rescore(state, caseId, now) {
  const item = getCase(state, caseId);
  const { p, hypotheses } = scoreHypotheses(item);
  const open = openChecks(item);
  const completed = item.checks.filter((c) => c.status === "completed").length;
  const wants = wantsAnotherCheck(p, completed, open);
  const options = rankChecks(p, open);
  const diagnosis = completed > 0 ? buildDiagnosis(hypotheses, wants) : null;
  return patchCase(
    state,
    caseId,
    { hypotheses, recommended: options[0] ? { ...options[0], needed: wants, options } : null, diagnosis },
    now
  );
}

export function generateHypotheses(state, caseId, now) {
  const item = getCase(state, caseId);
  if (!item?.evidence.length || item.hypotheses.length || item.escalation) return state;
  let next = rescore(state, caseId, now);
  const [top, second] = getCase(next, caseId).hypotheses;
  next = patchCase(next, caseId, { stage: Math.max(item.stage, 4) }, now);
  next = log(
    next,
    { caseId, title: "Hypotheses generated", detail: `${top.name} leads at ${top.confidence}%, ahead of ${lower(second.name)} at ${second.confidence}%.` },
    now
  );
  if (item.defectCategory === "Surface Cracks") {
    next = escalate(
      next,
      caseId,
      {
        rule: "safety",
        reason: "Safety-relevant defect",
        detail: "Cracks are safety-relevant under QP-140. The batch must be quarantined and a senior engineer must release the case before the agent continues.",
        evidence: item.evidence.filter((e) => e.sourceType === "Quality Procedures").map((e) => e.id),
      },
      now
    );
  }
  return next;
}

/* ------------------------------------------------------------------ */
/*  Step 5: diagnostic checks                                          */
/* ------------------------------------------------------------------ */

export function recommendCheck(state, caseId, now) {
  const item = getCase(state, caseId);
  if (!item?.hypotheses.length || !item.recommended || item.escalation || diagnosisLocked(item)) return state;
  const check = getCheck(item.recommended.id);
  const next = patchCase(state, caseId, { stage: Math.max(item.stage, 5) }, now);
  return log(
    next,
    { caseId, title: "Diagnostic check recommended", detail: `${check.id} ${check.name}: ${gainText(item.recommended.gain)}, about ${check.minutes} minutes.` },
    now
  );
}

export const gainText = (gain) =>
  gain < POLICY.minGain ? "confirms the leading cause with a measurement" : `expected to remove ${gain.toFixed(2)} bits of uncertainty`;

const setCheck = (item, checkId, patch) => item.checks.map((c) => (c.id === checkId ? { ...c, ...patch } : c));
const checkStatus = (item, checkId) => item?.checks.find((c) => c.id === checkId)?.status;

export function approveCheck(state, caseId, checkId, now, actor) {
  const item = getCase(state, caseId);
  if (!["available", "rejected"].includes(checkStatus(item, checkId)) || item.escalation || diagnosisLocked(item) || !item.hypotheses.length) return state;
  const check = getCheck(checkId);
  const next = patchCase(state, caseId, { checks: setCheck(item, checkId, { status: "approved" }), stage: Math.max(item.stage, 5) }, now);
  return log(next, { caseId, title: "Diagnostic check approved", detail: `${checkId} ${check.name} released to ${check.engineer}.`, actor: actor ?? item.engineer }, now);
}

export function rejectCheck(state, caseId, checkId, now) {
  const item = getCase(state, caseId);
  if (checkStatus(item, checkId) !== "available" || diagnosisLocked(item)) return state;
  let next = patchCase(state, caseId, { checks: setCheck(item, checkId, { status: "rejected" }) }, now);
  next = rescore(next, caseId, now);
  return log(next, { caseId, title: "Diagnostic check rejected", detail: `${checkId} ${getCheck(checkId).name} was declined. The agent moves to the next best check.`, actor: item.engineer }, now);
}

/** Take the measurement on the simulated machine. */
export function runCheck(state, caseId, checkId, now) {
  const item = getCase(state, caseId);
  if (checkStatus(item, checkId) !== "approved") return state;
  const batch = getBatch(state, item.batchId, item.plantId);
  return recordResult(state, item, checkId, { ...measureCheck(checkId, batch, item.attempts.length), manual: false }, now);
}

/** Or type in a result, for example to see how the agent reacts to a different finding. */
export function enterCheckResult(state, caseId, checkId, { outcome, notes }, now) {
  const item = getCase(state, caseId);
  if (checkStatus(item, checkId) !== "approved" || !OUTCOME_LEVEL[outcome]) return state;
  const finding = notes?.trim() || `Engineer recorded: ${lower(outcome)}.`;
  return recordResult(state, item, checkId, { value: null, level: OUTCOME_LEVEL[outcome], outcome, finding, manual: true }, now);
}

function recordResult(state, item, checkId, result, now) {
  const check = getCheck(checkId);
  let next = patchCase(
    state,
    item.id,
    {
      previousHypotheses: item.hypotheses.map(({ name, confidence }) => ({ name, confidence })),
      checks: setCheck(item, checkId, { status: "completed", result: { ...result, at: iso(now), by: check.engineer } }),
      diagnosisReview: null,
      stage: Math.max(item.stage, 6),
    },
    now
  );
  next = log(
    next,
    { caseId: item.id, title: "Diagnostic result entered", detail: `${checkId} ${check.name}: ${result.finding}${result.manual ? " Entered by hand." : ""}`, actor: check.engineer },
    now
  );
  next = rescore(next, item.id, now);
  const after = getCase(next, item.id);
  const top = after.hypotheses[0];
  next = log(next, { caseId: item.id, title: "Hypotheses revised", detail: `${top.name} now leads at ${top.confidence}%. ${after.diagnosis.status}.` }, now);
  return applyPolicy(next, item.id, now);
}

/** Escalate when the agent has run out of useful things to measure and still has no answer. */
function applyPolicy(state, caseId, now) {
  const item = getCase(state, caseId);
  const top = item.hypotheses[0];
  if (item.diagnosis.needsMore || item.acknowledged.includes("unresolved")) return state;
  const unmodelled = top.name === UNMODELLED;
  if (!unmodelled && top.probability >= POLICY.minimum) return state;
  return escalate(
    state,
    caseId,
    {
      rule: "unresolved",
      reason: unmodelled ? "No known cause fits" : "Low confidence",
      detail: unmodelled
        ? `Nothing measured so far supports a cause the agent knows. "${UNMODELLED}" leads at ${top.confidence}%, so a person has to find the mechanism.`
        : `${top.name} leads with only ${top.confidence}% and no remaining check is expected to change that much. The minimum for approval is ${pct(POLICY.minimum)}%.`,
      evidence: [],
    },
    now
  );
}

/* ------------------------------------------------------------------ */
/*  Step 6: diagnosis                                                  */
/* ------------------------------------------------------------------ */

function buildDiagnosis(hypotheses, needsMore) {
  const [top, second] = hypotheses;
  const unresolved = top.probability < POLICY.minimum || top.name === UNMODELLED;
  const list = (items) => items.slice(0, 3).map((x) => lower(x.label)).join(", ");
  const sentences = [`${top.name} is the best explanation at ${top.confidence}%, followed by ${lower(second.name)} at ${second.confidence}%.`];
  if (top.supporting.length) sentences.push(`Strongest support: ${list(top.supporting)}.`);
  if (top.contradicting.length) sentences.push(`Speaking against it: ${list(top.contradicting)}.`);
  if (needsMore) sentences.push("Another check is still expected to add useful information.");
  return {
    primary: top.name,
    probability: top.probability,
    confidence: top.confidence,
    unresolved,
    needsMore,
    status: unresolved ? "Unresolved" : needsMore ? "Probable, another check advised" : "Ready for engineer review",
    summary: sentences.join(" "),
    supporting: top.supporting,
    contradicting: top.contradicting,
  };
}

export const canApproveDiagnosis = (item) =>
  Boolean(item.diagnosis && !item.escalation && !diagnosisLocked(item)) &&
  (!item.diagnosis.unresolved || (item.diagnosis.primary === UNMODELLED && item.acknowledged.includes("unresolved")));

function acceptCause(state, caseId, cause, actor, now, { assigned = false, note = "" } = {}) {
  const item = getCase(state, caseId);
  let next = patchCase(
    state,
    caseId,
    {
      diagnosis: { ...item.diagnosis, primary: cause, assigned, status: assigned ? "Assigned by senior engineer" : "Approved by engineer" },
      diagnosisReview: { state: "approved", at: iso(now), by: actor, note },
      status: "Diagnosis Approved",
      escalation: null,
      stage: 7,
      actions: draftActions(cause, now),
      actionsApproved: false,
      actionsRejectedReason: null,
    },
    now
  );
  next = log(next, { caseId, title: "Diagnosis approved", detail: `${cause} ${assigned ? "assigned" : "accepted"} as the root cause.${note ? ` ${note}` : ""}`, actor }, now);
  return log(next, { caseId, title: "Corrective action drafted", detail: `${getCase(next, caseId).actions.length} actions drafted for ${lower(cause)}, waiting for approval.` }, now);
}

export function approveDiagnosis(state, caseId, now) {
  const item = getCase(state, caseId);
  if (!item || !canApproveDiagnosis(item)) return state;
  return acceptCause(state, caseId, item.diagnosis.primary, item.engineer, now);
}

/** The engineer disagrees: that opinion counts as evidence against the cause, but not as proof. */
export function rejectDiagnosis(state, caseId, reason, now) {
  const item = getCase(state, caseId);
  if (!item?.diagnosis || diagnosisLocked(item) || item.escalation) return state;
  const cause = item.diagnosis.primary;
  let next = patchCase(
    state,
    caseId,
    {
      diagnosisReview: { state: "rejected", at: iso(now), by: item.engineer, reason, cause },
      findings: [...item.findings, { id: `ENG-${item.findings.length + 1}`, label: "Engineer's rejection", factors: { [cause]: 0.2, other: 1 } }],
      previousHypotheses: item.hypotheses.map(({ name, confidence }) => ({ name, confidence })),
      checks: item.checks.map((c) => (c.status === "rejected" ? { ...c, status: "available" } : c)),
      stage: 6,
    },
    now
  );
  next = log(next, { caseId, title: "Diagnosis rejected", detail: `${cause} rejected: ${reason}`, actor: item.engineer }, now);
  next = rescore(next, caseId, now);
  return applyPolicy(next, caseId, now);
}

/* ------------------------------------------------------------------ */
/*  Escalation                                                         */
/* ------------------------------------------------------------------ */

function escalate(state, caseId, { rule, reason, detail, evidence = [], actor = AGENT }, now) {
  const item = getCase(state, caseId);
  if (item.escalation || (rule && item.acknowledged.includes(rule))) return state;
  const next = patchCase(state, caseId, { status: "Escalated", escalation: { rule, reason, detail, evidence, at: iso(now), raisedBy: actor } }, now);
  return log(next, { caseId, title: "Case escalated", detail: `${reason}. ${detail}`, actor, status: "Escalated" }, now);
}

export function escalateByEngineer(state, caseId, reason, now) {
  const item = getCase(state, caseId);
  if (!item || item.escalation || !item.diagnosis || diagnosisLocked(item)) return state;
  return escalate(state, caseId, { rule: null, reason: "Raised by the engineer", detail: reason, actor: item.engineer }, now);
}

/** Senior engineer sends the case back to the agent. */
export function returnToInvestigation(state, caseId, note, now) {
  const item = getCase(state, caseId);
  if (!item?.escalation) return state;
  const { rule } = item.escalation;
  let next = patchCase(
    state,
    caseId,
    {
      escalation: null,
      status: "Under Investigation",
      acknowledged: rule ? [...item.acknowledged, rule] : item.acknowledged,
      checks: item.checks.map((c) => (c.status === "rejected" ? { ...c, status: "available" } : c)),
    },
    now
  );
  if (item.hypotheses.length) next = rescore(next, caseId, now);
  return log(next, { caseId, title: "Escalation resolved", detail: note?.trim() || "Released back to the investigation.", actor: SENIOR_ENGINEER }, now);
}

/** Senior engineer decides the root cause directly. Possible once the agent has scored hypotheses. */
export function assignRootCause(state, caseId, cause, note, now) {
  const item = getCase(state, caseId);
  if (!item?.escalation || !item.hypotheses.length || !CAUSE_INFO[cause]) return state;
  let next = state;
  if (!item.diagnosis) next = patchCase(next, caseId, { diagnosis: buildDiagnosis(item.hypotheses, false) }, now);
  return acceptCause(next, caseId, cause, SENIOR_ENGINEER, now, { assigned: true, note: note?.trim() });
}

/* ------------------------------------------------------------------ */
/*  Step 7: corrective action and monitoring                           */
/* ------------------------------------------------------------------ */

export const planEditable = (item) => diagnosisLocked(item) && !item.actionsApproved && item.status !== "Closed";

export function saveActions(state, caseId, actions, now) {
  const item = getCase(state, caseId);
  return item && planEditable(item) ? patchCase(state, caseId, { actions }, now) : state;
}

export function approveActions(state, caseId, now) {
  const item = getCase(state, caseId);
  if (!item || !planEditable(item) || !item.actions.length || item.actions.some((x) => !x.description.trim())) return state;
  const next = patchCase(state, caseId, { actionsApproved: true, actionsRejectedReason: null, status: "Corrective Action Approved" }, now);
  return log(next, { caseId, title: "Corrective action approved", detail: `${item.actions.length} actions released to their owners.`, actor: item.engineer }, now);
}

export function rejectActions(state, caseId, reason, now) {
  const item = getCase(state, caseId);
  if (!item || !planEditable(item)) return state;
  const next = patchCase(state, caseId, { actionsRejectedReason: reason }, now);
  return log(next, { caseId, title: "Corrective action rejected", detail: reason, actor: item.engineer }, now);
}

export const canUpdateActions = (item) =>
  item.actionsApproved && !["Closed", "Verified"].includes(item.status) && !item.effectiveness && !item.monitoring.length;

export function setActionStatus(state, caseId, actionId, status, now) {
  const item = getCase(state, caseId);
  const action = item?.actions.find((x) => x.id === actionId);
  if (!action || action.kind === "monitor" || !canUpdateActions(item)) return state;
  const actions = item.actions.map((x) => (x.id === actionId ? { ...x, status } : x));
  let next = patchCase(state, caseId, { actions, status: "Corrective Action In Progress" }, now);
  next = log(next, { caseId, title: "Corrective action updated", detail: `${actionId} set to ${lower(status)}: ${action.description}`, actor: action.owner }, now);

  // The physical effect. The machine is only repaired if the right thing was fixed.
  const remedies = actions.filter((x) => x.kind === "remedy");
  const machine = next.plant.machines[item.plantId];
  if (remedies.length && remedies.every(isDone) && machine.fault?.cause === item.diagnosis.primary) {
    next = patchMachine(next, item.plantId, { fault: null });
  }
  return next;
}

export const monitoringOpen = (item) =>
  item.actionsApproved &&
  item.monitoring.length < MONITORING_BATCHES &&
  item.actions.every((x) => x.kind === "monitor" || isDone(x));

export function runMonitoringBatch(state, caseId, now) {
  const item = getCase(state, caseId);
  if (!item || !monitoringOpen(item)) return state;
  const { batch, state: produced } = runBatch(state, item.plantId, now);
  const defects = batch.defects[item.defectCategory];
  const rate = defects / batch.inspected;
  const row = { batchId: batch.id, inspections: batch.inspected, defects, rate, result: rate >= ALARM_RATE ? "Fail" : "Pass", at: iso(now) };
  const monitoring = [...item.monitoring, row];
  let next = patchCase(produced, caseId, { monitoring, status: "Corrective Action In Progress" }, now);
  next = log(
    next,
    { caseId, title: "Monitoring batch recorded", detail: `Batch ${batch.id}: ${defects} of ${batch.inspected} units with ${lower(item.defectCategory)} (${(rate * 100).toFixed(1)}%).`, actor: item.inspector },
    now
  );
  return monitoring.length === MONITORING_BATCHES ? assess(next, caseId, now) : next;
}

function assess(state, caseId, now) {
  const item = getCase(state, caseId);
  const batch = getBatch(state, item.batchId, item.plantId);
  const sum = (key) => item.monitoring.reduce((s, m) => s + m[key], 0);
  const effectiveness = {
    ...assessEffectiveness({
      beforeN: batch.inspected,
      beforeDefects: batch.defects[item.defectCategory],
      afterN: sum("inspections"),
      afterDefects: sum("defects"),
    }),
    at: iso(now),
  };
  const failed = effectiveness.result === "Ineffective";
  const next = patchCase(
    state,
    caseId,
    {
      effectiveness,
      status: failed ? "Corrective Action In Progress" : "Verified",
      actions: item.actions.map((x) => (failed ? x : { ...x, status: "Verified" })),
    },
    now
  );
  return log(next, { caseId, title: "Effectiveness assessed", detail: `${effectiveness.result}. ${effectiveness.rationale}`, status: failed ? "Failed" : "Completed" }, now);
}

/** The fix did not work. That is strong evidence against the approved cause, so use it. */
export function reopenCase(state, caseId, now) {
  const item = getCase(state, caseId);
  if (item?.effectiveness?.result !== "Ineffective") return state;
  const cause = item.diagnosis.primary;
  let next = patchCase(
    state,
    caseId,
    {
      attempts: [...item.attempts, { cause, monitoring: item.monitoring, effectiveness: item.effectiveness, actions: item.actions }],
      findings: [
        ...item.findings,
        { id: `FIX-${item.attempts.length + 1}`, label: `Defect persisted after the ${lower(cause)} fix`, factors: { [cause]: 0.02, other: 1 } },
      ],
      previousHypotheses: item.hypotheses.map(({ name, confidence }) => ({ name, confidence })),
      checks: item.checks.map((c) => (c.status === "rejected" ? { ...c, status: "available" } : c)),
      acknowledged: item.acknowledged.filter((r) => r !== "unresolved"),
      diagnosisReview: null,
      actions: [],
      actionsApproved: false,
      monitoring: [],
      effectiveness: null,
      status: "Under Investigation",
      stage: 6,
    },
    now
  );
  next = log(next, { caseId, title: "Investigation reopened", detail: `Correcting ${lower(cause)} did not remove the defect. The agent counts this against that cause.`, actor: item.engineer }, now);
  next = rescore(next, caseId, now);
  return applyPolicy(next, caseId, now);
}

export const canClose = (item) => item.status === "Verified" && Boolean(item.effectiveness);

export function closeCase(state, caseId, now) {
  const item = getCase(state, caseId);
  if (!item || !canClose(item)) return state;
  const next = patchCase(state, caseId, { status: "Closed", closedAt: iso(now) }, now);
  return log(next, { caseId, title: "Investigation closed", detail: `Closed with effectiveness assessed as ${lower(item.effectiveness.result)}.`, actor: item.engineer }, now);
}

/* ------------------------------------------------------------------ */
/*  Ground truth: shown only after a case is closed                    */
/* ------------------------------------------------------------------ */

export function groundTruth(state, item) {
  const batch = item.evidence.length ? getBatch(state, item.batchId, item.plantId) : null;
  if (!batch) return null;
  return { cause: batch.fault?.cause ?? null, severity: batch.fault?.severity ?? 0, latents: batch.latents };
}

/* ------------------------------------------------------------------ */
/*  Auto-run                                                           */
/* ------------------------------------------------------------------ */

/**
 * Perform the next step of a case with a simulated engineer who accepts what the agent
 * proposes. Returns null when a person is needed (escalation) or the case is closed.
 */
export function autoStep(state, caseId, now) {
  const item = getCase(state, caseId);
  if (!item || item.escalation || item.status === "Closed") return null;
  const step = (stage, next) => (next === state ? null : { state: next, stage });
  if (item.status === "Draft") return null;
  if (!item.vision) {
    return item.image?.kind === "simulated" ? step(2, recordVision(state, caseId, analyzeSimulatedImage(item.image), now)) : null;
  }
  if (!item.evidence.length) return step(3, retrieveEvidence(state, caseId, now));
  if (!item.hypotheses.length) return step(4, generateHypotheses(state, caseId, now));
  const approved = item.checks.find((c) => c.status === "approved");
  if (approved) return step(6, runCheck(state, caseId, approved.id, now));
  if (!diagnosisLocked(item)) {
    if (!item.diagnosis || item.diagnosis.needsMore) {
      if (!item.recommended) return null;
      return step(5, approveCheck(recommendCheck(state, caseId, now), caseId, item.recommended.id, now));
    }
    return step(7, approveDiagnosis(state, caseId, now));
  }
  if (!item.actionsApproved) return step(7, approveActions(state, caseId, now));
  const todo = item.actions.find((x) => x.kind !== "monitor" && !isDone(x));
  if (todo) return step(7, setActionStatus(state, caseId, todo.id, "Completed", now));
  if (monitoringOpen(item)) return step(7, runMonitoringBatch(state, caseId, now));
  if (item.effectiveness?.result === "Ineffective") return step(6, reopenCase(state, caseId, now));
  return step(7, closeCase(state, caseId, now));
}

/* ------------------------------------------------------------------ */
/*  Numbers for the dashboards                                         */
/* ------------------------------------------------------------------ */

export function summarize(state) {
  const batches = state.plant.batches.filter((b) => !b.sandbox);
  const inspected = batches.reduce((s, b) => s + b.inspected, 0);
  const defective = batches.reduce((s, b) => s + b.defective, 0);
  const byCategory = DEFECT_CATEGORIES.map((name) => ({
    name,
    color: CATEGORY_COLORS[name],
    value: batches.reduce((s, b) => s + b.defects[name], 0),
  }));
  const open = state.cases.filter((c) => !["Closed", "Draft"].includes(c.status));
  const closed = state.cases.filter((c) => c.status === "Closed");
  const correct = closed.filter((c) => groundTruth(state, c)?.cause === c.diagnosis.primary).length;
  const approvals = {
    diagnoses: open.filter((c) => !c.escalation && c.diagnosis && !c.diagnosis.needsMore && !diagnosisLocked(c)).length,
    plans: open.filter((c) => diagnosisLocked(c) && !c.actionsApproved).length,
    escalations: open.filter((c) => c.escalation).length,
  };
  return { batches, inspected, defective, byCategory, open, closed, correct, approvals };
}

/** Things that need a person, newest first. */
export function notificationsOf(state) {
  const list = [];
  for (const c of state.cases) {
    if (c.status === "Closed" || c.status === "Draft") continue;
    const add = (kind, title, detail) => list.push({ id: `${c.id}:${kind}:${c.attempts.length}`, caseId: c.id, title, detail, at: c.updatedAt });
    if (c.escalation) add(`escalation-${c.escalation.rule}`, "Escalation needs a decision", `${c.id} · ${c.escalation.reason}`);
    else if (canApproveDiagnosis(c) && !c.diagnosis.needsMore) add("diagnosis", "Diagnosis waiting for approval", `${c.id} · ${c.diagnosis.primary}, ${c.diagnosis.confidence}%`);
    else if (planEditable(c)) add("plan", "Action plan waiting for approval", `${c.id} · ${c.actions.length} actions`);
    else if (c.effectiveness?.result === "Ineffective") add("ineffective", "Corrective action did not work", `${c.id} · reopen the investigation`);
    else if (canClose(c)) add("close", "Case ready to close", `${c.id} · ${c.effectiveness.result}`);
  }
  for (const id of MACHINE_IDS) {
    const status = machineStatus(state, id);
    if (status.label === "Alarm") {
      list.push({ id: `alarm:${status.batch.id}`, caseId: null, title: `Quality alarm on ${id}`, detail: `Batch ${status.batch.id} · ${dominantCategory(status.batch)}`, at: status.batch.at });
    }
  }
  return list.sort((a, b) => new Date(b.at) - new Date(a.at));
}
