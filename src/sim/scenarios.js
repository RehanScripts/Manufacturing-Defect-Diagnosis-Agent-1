/** Six prepared cases, each showing a different path through the workflow. */
import { UNMODELLED, MACHINES } from "./spec.js";
import { createCase, getCase } from "./engine.js";

export const SCENARIOS = [
  {
    id: "A",
    seed: "scenario-A-1",
    title: "Scratches with a misleading first clue",
    summary: "An overdue tool looks like the culprit. The physical check decides.",
    defect: "Surface Scratches",
    severity: "Medium",
    machineId: "CNC-07",
    componentId: "PMH-88213",
    note: "Start here. It shows why the agent measures before it concludes.",
    fault: { cause: "Fixture Misalignment", severity: 0.7, direction: 1 },
    overrides: { vibration: 2.0, toolOverdue: 24, fixtureCalMonths: 9, feedTraceMissing: false },
    series: "drift",
    description: "Parallel scratch cluster on the machined top face, close to the pocket.",
    imageSeverity: 0.7,
  },
  {
    id: "B",
    seed: "scenario-B-2",
    title: "Bore drift caused by tool wear",
    summary: "The straightforward case: records and measurement agree.",
    defect: "Dimensional Deviation",
    severity: "High",
    machineId: "CNC-12",
    componentId: "PMH-88207",
    note: "A clean run from report to closure.",
    fault: { cause: "Tool Wear", severity: 0.85, direction: 1 },
    overrides: { toolOverdue: 46, feedTraceMissing: false },
    series: "drift",
    description: "Bore diameter leaves tolerance and gets worse through the batch.",
    imageSeverity: 0.8,
  },
  {
    id: "C",
    seed: "scenario-C-6",
    title: "Burrs with a missing process record",
    summary: "The feed trace is not on file, so the agent stops and asks.",
    defect: "Burr Formation",
    severity: "Medium",
    machineId: "CNC-11",
    componentId: "PMH-88201",
    note: "Shows how a documentation gap is handled.",
    fault: { cause: "Incorrect Machining Parameters", severity: 0.8, direction: 1 },
    overrides: { feedTraceMissing: true },
    description: "Rolled burr along the pocket edge, above the 0.05 mm limit for sealing faces.",
    imageSeverity: 0.75,
  },
  {
    id: "D",
    seed: "scenario-D-1",
    title: "Crack with conflicting records",
    summary: "Safety-relevant defect. Coolant and material records both look bad.",
    defect: "Surface Cracks",
    severity: "Critical",
    machineId: "CNC-14",
    componentId: "PMH-88196",
    note: "Needs a senior engineer's release before the agent may continue.",
    fault: { cause: "Coolant-Related Issue", severity: 0.7, direction: 1 },
    overrides: { coolantLog: 7.4, hardnessCert: 87.6, feedTraceMissing: false },
    description: "Fine branching crack at the pocket corner. Batch quarantined.",
    imageSeverity: 0.8,
  },
  {
    id: "E",
    seed: "scenario-E-5",
    title: "A cause the agent does not know",
    summary: "Every measurement comes back normal, yet the scratches are real.",
    defect: "Surface Scratches",
    severity: "High",
    machineId: "CNC-11",
    componentId: "PMH-88140",
    note: "The right answer is to escalate, not to guess.",
    fault: { cause: UNMODELLED, severity: 0.8, direction: 1 },
    overrides: { feedTraceMissing: false, vibration: 1.3, toolOverdue: -40 },
    description: "Irregular scratches on the top face. The process looked normal during the shift.",
    imageSeverity: 0.45,
  },
  {
    id: "F",
    seed: "scenario-F-11",
    title: "The fix that did not work",
    summary: "The tool really is worn, but it is not the cause. Monitoring exposes it.",
    defect: "Surface Scratches",
    severity: "Medium",
    machineId: "CNC-07",
    componentId: "PMH-88219",
    note: "Follow it to monitoring to see the case reopen and recover.",
    fault: { cause: "Fixture Misalignment", severity: 0.7, direction: 1 },
    overrides: { vibration: 2.0, toolOverdue: 24, fixtureCalMonths: 9, feedTraceMissing: false },
    series: "drift",
    description: "Parallel scratches on the top face, first seen after a long tool run.",
    imageSeverity: 0.6,
  },
];

const DRIFT = [-0.6, 0.9, -1.1, 1.4, 0.8, 2.2, 1.1, 3.0, 2.4, 3.9, 3.1, 4.6, 4.0, 5.2, 5.9, 5.1, 6.6, 6.0, 7.3, 6.7, 8.1, 7.4, 8.8, 8.2];

export function loadScenario(state, scenarioId, now) {
  const s = SCENARIOS.find((x) => x.id === scenarioId);
  const id = `MQI-DEMO-${s.id}`;
  // Loading a scenario again starts it from the beginning.
  const plantId = `SBX-${id}`;
  const clean = {
    ...state,
    cases: state.cases.filter((c) => c.id !== id),
    plant: { ...state.plant, batches: state.plant.batches.filter((b) => b.plantId !== plantId) },
  };
  const overrides = { ...s.overrides, ...(s.series === "drift" ? { boreSeries: DRIFT } : {}) };
  const created = createCase(
    clean,
    {
      componentId: s.componentId,
      batchId: `B-90${"ABCDEF".indexOf(s.id) + 1}`,
      machineId: s.machineId,
      defectCategory: s.defect,
      severity: s.severity,
      description: s.description,
      inspector: "A. Kulkarni",
      image: { kind: "simulated", seed: `scenario-${s.id}`, category: s.defect, severity: s.imageSeverity },
      faultSetup: s.fault,
    },
    now
  );
  return {
    caseId: id,
    state: {
      ...created.state,
      cases: created.state.cases.map((c) =>
        c.id === created.caseId ? { ...c, id, plantId, overrides, simSeed: s.seed, scenario: s.id, engineer: MACHINES[s.machineId].engineer } : c
      ),
      audit: created.state.audit.map((e, i) => (i === 0 ? { ...e, caseId: id } : e)),
    },
  };
}

export const scenarioOf = (state, caseId) => SCENARIOS.find((s) => s.id === getCase(state, caseId)?.scenario) || null;
