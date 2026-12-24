import { describe, expect, it } from "vitest";
import * as e from "../src/sim/engine.js";
import { CAUSES, DEFECT_CATEGORIES, MACHINE_IDS, UNMODELLED } from "../src/sim/spec.js";
import { SCENARIOS, loadScenario } from "../src/sim/scenarios.js";
import { createInitialState } from "../src/sim/seed.js";

const NOW = Date.UTC(2026, 11, 1, 9);
const form = (extra = {}) => ({
  componentId: "PMH-1",
  batchId: "B-300",
  machineId: "CNC-07",
  inspectedAt: new Date(NOW).toISOString(),
  defectCategory: "Surface Scratches",
  severity: "Medium",
  description: "Parallel scratches on the top face",
  inspector: "A. Kulkarni",
  faultSetup: "Fixture Misalignment",
  image: { kind: "simulated", seed: "t", category: "Surface Scratches", severity: 0.8 },
  ...extra,
});

/** Run a case with the simulated engineer. A senior engineer releases escalations, or assigns `assign`. */
function play(state, caseId, { until = () => false, assign } = {}) {
  let next = state;
  for (let i = 0; i < 150; i += 1) {
    const item = e.getCase(next, caseId);
    if (item.status === "Closed" || until(item)) return next;
    const step = e.autoStep(next, caseId, NOW);
    if (step) next = step.state;
    else if (item.escalation && item.escalation.rule !== "unresolved") next = e.returnToInvestigation(next, caseId, "ok", NOW);
    else if (item.escalation) next = e.assignRootCause(next, caseId, assign ?? e.groundTruth(next, item).cause, "Decided on site", NOW);
    else next = e.escalateByEngineer(next, caseId, "Not convincing", NOW);
  }
  throw new Error(`${caseId} never finished: ${e.getCase(next, caseId).status}`);
}
const start = (extra) => e.createCase(e.createWorld("test"), form(extra), NOW);

describe("scenarios", () => {
  const run = (id, options) => {
    const { state, caseId } = loadScenario(e.createWorld("any seed"), id, NOW);
    const end = play(state, caseId, options);
    return { end, item: e.getCase(end, caseId) };
  };

  it.each(SCENARIOS.map((s) => [s.id]))("%s closes with the hidden fault found and fixed", (id) => {
    const { end, item } = run(id);
    expect(item.status).toBe("Closed");
    expect(item.diagnosis.primary).toBe(e.groundTruth(end, item).cause);
    expect(item.effectiveness.result).toBe("Effective");
    expect(end.plant.machines[item.plantId].fault).toBeNull();
  });

  it("A starts on the wrong cause and corrects itself through measurement", () => {
    const { state, caseId } = loadScenario(e.createWorld("s"), "A", NOW);
    const scored = e.getCase(play(state, caseId, { until: (c) => c.hypotheses.length > 0 }), caseId);
    expect(scored.hypotheses[0].name).toBe("Tool Wear");
    expect(run("A").item.diagnosis.primary).toBe("Fixture Misalignment");
  });

  it("C stops for the missing record, D for safety, E because no known cause fits", () => {
    const reason = (id) => run(id).item.timeline.filter((t) => t.title === "Case escalated").map((t) => t.detail);
    expect(reason("C")[0]).toMatch(/Missing production records/);
    expect(reason("D")[0]).toMatch(/Safety-relevant/);
    expect(reason("E")[0]).toMatch(/No known cause fits/);
  });

  it("F fails its first fix, reopens and recovers", () => {
    const { item } = run("F");
    expect(item.attempts).toHaveLength(1);
    expect(item.attempts[0].cause).toBe("Tool Wear");
    expect(item.attempts[0].effectiveness.result).toBe("Ineffective");
  });
});

describe("every combination", () => {
  it("of defect and hidden fault can be worked through to closure", () => {
    for (const defectCategory of DEFECT_CATEGORIES) {
      for (const faultSetup of [...CAUSES, "random"]) {
        const image = { kind: "simulated", seed: "t", category: defectCategory, severity: 0.8 };
        const { state, caseId } = start({ defectCategory, faultSetup, image });
        const item = e.getCase(play(state, caseId), caseId);
        expect(item.status, `${defectCategory} / ${faultSetup}`).toBe("Closed");
        expect(item.effectiveness.result).not.toBe("Ineffective");
      }
    }
  }, 60000);
});

describe("rules", () => {
  const diagnosed = () => {
    const { state, caseId } = start();
    return { caseId, state: play(state, caseId, { until: (c) => c.diagnosis && !c.diagnosis.needsMore }) };
  };

  it("the agent's scores do not change when the hidden truth is altered", () => {
    const { state, caseId } = start();
    const ready = play(state, caseId, { until: (c) => c.evidence.length > 0 });
    const tampered = {
      ...ready,
      plant: {
        ...ready.plant,
        batches: ready.plant.batches.map((b) => ({ ...b, fault: { cause: UNMODELLED, severity: 1 }, latents: null })),
      },
    };
    const score = (s) => e.getCase(e.generateHypotheses(s, caseId, NOW), caseId).hypotheses;
    expect(score(tampered)).toEqual(score(ready));
  });

  it("steps cannot be skipped", () => {
    const { state, caseId } = start();
    for (const fn of [e.retrieveEvidence, e.generateHypotheses, e.recommendCheck, e.approveDiagnosis, e.approveActions, e.runMonitoringBatch, e.reopenCase, e.closeCase]) {
      expect(fn(state, caseId, NOW)).toBe(state);
    }
    expect(e.runCheck(state, caseId, "CHK-01", NOW)).toBe(state);
    expect(e.approveCheck(state, caseId, "CHK-01", NOW)).toBe(state);
  });

  it("there is no diagnosis without a physical check", () => {
    const { state, caseId } = start();
    const scored = play(state, caseId, { until: (c) => c.hypotheses.length > 0 });
    expect(e.getCase(scored, caseId).diagnosis).toBeNull();
  });

  it("fixing the wrong cause leaves the fault in the machine", () => {
    const { state, caseId } = diagnosed();
    let next = e.escalateByEngineer(state, caseId, "Second opinion", NOW);
    next = e.assignRootCause(next, caseId, "Coolant-Related Issue", "Gut feeling", NOW);
    next = play(next, caseId, { until: (c) => c.effectiveness });
    const item = e.getCase(next, caseId);
    expect(item.effectiveness.result).toBe("Ineffective");
    expect(next.plant.machines[item.plantId].fault.cause).toBe("Fixture Misalignment");
    expect(e.closeCase(next, caseId, NOW)).toBe(next);
    const reopened = e.getCase(e.reopenCase(next, caseId, NOW), caseId);
    expect(reopened.hypotheses.find((h) => h.name === "Coolant-Related Issue").confidence).toBeLessThan(5);
  });

  it("a plan without its remedy does not repair anything", () => {
    const { state, caseId } = diagnosed();
    let next = e.approveDiagnosis(state, caseId, NOW);
    next = e.saveActions(next, caseId, e.getCase(next, caseId).actions.filter((a) => a.kind !== "remedy"), NOW);
    next = play(next, caseId, { until: (c) => c.effectiveness });
    expect(e.getCase(next, caseId).effectiveness.result).toBe("Ineffective");
  });

  it("rejecting a diagnosis lowers that cause", () => {
    const { state, caseId } = diagnosed();
    const cause = e.getCase(state, caseId).diagnosis.primary;
    const p = (s) => e.getCase(s, caseId).hypotheses.find((h) => h.name === cause).probability;
    expect(p(e.rejectDiagnosis(state, caseId, "I disagree", NOW))).toBeLessThan(p(state));
  });

  it("excluding a record changes the scores and including it restores them", () => {
    const { state, caseId } = start();
    const scored = play(state, caseId, { until: (c) => c.hypotheses.length > 0 });
    const top = (s) => e.getCase(s, caseId).hypotheses[0].probability;
    const id = e.getCase(scored, caseId).evidence[0].id;
    const without = e.setEvidenceExcluded(scored, caseId, id, true, NOW);
    expect(top(without)).not.toBe(top(scored));
    expect(top(e.setEvidenceExcluded(without, caseId, id, false, NOW))).toBeCloseTo(top(scored), 10);
  });

  it("a result entered by hand drives the scores and is marked", () => {
    const { state, caseId } = start();
    let next = play(state, caseId, { until: (c) => c.hypotheses.length > 0 });
    const coolant = (st) => e.getCase(st, caseId).hypotheses.find((h) => h.name === "Coolant-Related Issue").probability;
    const before = coolant(next);
    next = e.approveCheck(next, caseId, "CHK-04", NOW);
    next = e.enterCheckResult(next, caseId, "CHK-04", { outcome: "Supports hypothesis", notes: "" }, NOW);
    expect(e.getCase(next, caseId).checks.find((c) => c.id === "CHK-04").result.manual).toBe(true);
    expect(coolant(next)).toBeGreaterThan(before * 3);
  });

  it("all checks can be declined without getting stuck", () => {
    const { state, caseId } = start();
    let next = play(state, caseId, { until: (c) => c.hypotheses.length > 0 });
    for (const c of e.getCase(next, caseId).checks) next = e.rejectCheck(next, caseId, c.id, NOW);
    expect(e.getCase(next, caseId).recommended).toBeNull();
    expect(e.autoStep(next, caseId, NOW)).toBeNull();
    expect(e.approveCheck(next, caseId, "CHK-02", NOW)).not.toBe(next);
  });

  it("offers to correct the category when the picture disagrees", () => {
    const { state, caseId } = start({ defectCategory: "Burr Formation" });
    const next = play(state, caseId, { until: (c) => c.vision });
    expect(e.visionDisagrees(e.getCase(next, caseId))).toBe(true);
    expect(e.getCase(e.applyDetectedCategory(next, caseId, NOW), caseId).defectCategory).toBe("Surface Scratches");
  });

  it("drafts can be saved, edited, started and deleted", () => {
    const { state, caseId } = e.createCase(e.createWorld("d"), form({ description: "" }), NOW, { draft: true });
    expect(e.getCase(state, caseId).status).toBe("Draft");
    expect(e.getCase(e.updateReport(state, caseId, form(), NOW), caseId).status).toBe("Under Investigation");
    expect(e.getCase(e.deleteDraft(state, caseId, NOW), caseId)).toBeNull();
  });

  it("numbers new cases correctly after a scenario was loaded", () => {
    const loaded = loadScenario(e.createWorld("n"), "A", NOW).state;
    expect(e.createCase(loaded, form(), NOW).caseId).toBe("MQI-2026-0101");
  });
});

describe("production line", () => {
  it("raises alarms, holds the machine during a case and restarts it afterwards", () => {
    let state = e.setFault(e.createWorld("line"), "CNC-12", "Tool Wear", 0.9);
    for (let i = 0; i < 10 && !e.isLineAlarm(state, "CNC-12"); i += 1) state = e.runShift(state, NOW, { faults: false });
    expect(e.isLineAlarm(state, "CNC-12")).toBe(true);
    const opened = e.openCaseFromBatch(state, e.latestBatch(state, "CNC-12").id, NOW);
    const produced = (s) => s.plant.batches.filter((b) => b.plantId === "CNC-12").length;
    expect(produced(e.runShift(opened.state, NOW))).toBe(produced(opened.state));
    const closed = play(opened.state, opened.caseId);
    expect(e.machineStatus(closed, "CNC-12").label).toBe("Running");
    expect(produced(e.runShift(closed, NOW))).toBe(produced(closed) + 1);
  });

  it("keeps a bounded history without losing the batches of a case", () => {
    let state = createInitialState(NOW);
    for (let i = 0; i < 100; i += 1) state = e.runShift(state, NOW, { faults: false });
    expect(state.plant.batches.length).toBeLessThan(300);
    for (const c of state.cases) expect(e.getBatch(state, c.batchId, c.plantId)).not.toBeNull();
  });
});

describe("starting history", () => {
  it("shows cases at different stages, with times in order and in the past", () => {
    const state = createInitialState(NOW);
    const statuses = state.cases.map((c) => c.status);
    expect(statuses).toContain("Closed");
    expect(statuses).toContain("Under Investigation");
    expect(statuses).toContain("Corrective Action In Progress");
    for (const c of state.cases) {
      const times = [c.createdAt, ...c.timeline.map((t) => t.at)].map((t) => new Date(t).getTime());
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(Math.max(...times)).toBeLessThanOrEqual(NOW);
    }
    expect(Object.keys(state.plant.machines).filter((id) => MACHINE_IDS.includes(id))).toHaveLength(4);
  });

  it("works with any seed", () => {
    for (const seed of ["1", "factory", "zzz", "2026", "pune-9"]) {
      const { cases } = createInitialState(NOW, seed);
      expect(cases.length).toBeGreaterThanOrEqual(5);
    }
  });
});
