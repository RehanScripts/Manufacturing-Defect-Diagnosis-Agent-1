/**
 * The plant's fixed facts: machines, specification limits, defect families and causes.
 */

export const FACILITY = "Pune Manufacturing Lab";
export const COMPONENT = "Precision Metal Housing";

export const DEFECT_CATEGORIES = [
  "Surface Scratches",
  "Dimensional Deviation",
  "Burr Formation",
  "Surface Cracks",
];

export const CATEGORY_COLORS = {
  "Surface Scratches": "#2563EB",
  "Dimensional Deviation": "#0EA5E9",
  "Burr Formation": "#F59E0B",
  "Surface Cracks": "#DC2626",
};

export const UNMODELLED = "Unmodelled Cause";

/** Causes the agent has an explicit model for, plus the "none of these" hypothesis. */
export const CAUSES = [
  "Tool Wear",
  "Fixture Misalignment",
  "Incorrect Machining Parameters",
  "Material Inconsistency",
  "Coolant-Related Issue",
  "Measurement Variation",
  UNMODELLED,
];

export const CAUSE_COLORS = {
  "Tool Wear": "#2563EB",
  "Fixture Misalignment": "#0EA5E9",
  "Incorrect Machining Parameters": "#F59E0B",
  "Material Inconsistency": "#8B5CF6",
  "Coolant-Related Issue": "#DC2626",
  "Measurement Variation": "#059669",
  [UNMODELLED]: "#64748B",
};

export const LIMITS = {
  toolWear: 0.25, // mm flank wear, replace above
  fixtureOffset: 0.02, // mm total indicator reading
  feedDeviation: 0.2, // fraction of the 0.15 mm/rev setpoint, i.e. window 0.12–0.18
  hardnessMin: 88, // HRB
  hardnessMax: 95,
  coolantMin: 8, // % concentration
  coolantMax: 10,
  gaugeRR: 30, // % of tolerance
  vibration: 2.0, // mm/s
  toolInterval: 240, // production cycles
};

export const FEED_SETPOINT = 0.15;
/** A batch raises an alarm, and an action counts as effective, relative to this rate. */
export const TARGET_RATE = 0.04;
export const ALARM_RATE = 0.06;

/** How prone each machine is to each fault (relative weights). */
export const MACHINES = {
  "CNC-07": {
    line: "Line 3 — CNC Cell 2",
    engineer: "R. Deshmukh",
    propensity: { "Tool Wear": 3, "Fixture Misalignment": 5, "Incorrect Machining Parameters": 2, "Material Inconsistency": 2, "Coolant-Related Issue": 2, "Measurement Variation": 1, [UNMODELLED]: 0.8 },
  },
  "CNC-11": {
    line: "Line 1 — CNC Cell 1",
    engineer: "P. Joshi",
    propensity: { "Tool Wear": 2, "Fixture Misalignment": 1.5, "Incorrect Machining Parameters": 5, "Material Inconsistency": 4, "Coolant-Related Issue": 1.5, "Measurement Variation": 1, [UNMODELLED]: 0.8 },
  },
  "CNC-12": {
    line: "Line 1 — CNC Cell 1",
    engineer: "S. Iyer",
    propensity: { "Tool Wear": 5, "Fixture Misalignment": 2, "Incorrect Machining Parameters": 2, "Material Inconsistency": 1.5, "Coolant-Related Issue": 1.5, "Measurement Variation": 2.5, [UNMODELLED]: 0.8 },
  },
  "CNC-14": {
    line: "Line 4 — CNC Cell 5",
    engineer: "A. Kulkarni",
    propensity: { "Tool Wear": 2, "Fixture Misalignment": 1.5, "Incorrect Machining Parameters": 2, "Material Inconsistency": 3.5, "Coolant-Related Issue": 5, "Measurement Variation": 1, [UNMODELLED]: 0.8 },
  },
};

export const MACHINE_IDS = Object.keys(MACHINES);
export const LINES = Array.from(new Set(Object.values(MACHINES).map((m) => m.line)));
export const ENGINEERS = ["R. Deshmukh", "A. Kulkarni", "S. Iyer", "M. Fernandes", "P. Joshi"];
export const SENIOR_ENGINEER = "V. Rao";
export const AGENT = "AI Investigation Agent";

/** Strength (0–1) with which each cause produces each defect family. */
export const CAUSE_EFFECT = {
  "Tool Wear": { "Surface Scratches": 0.8, "Dimensional Deviation": 0.85, "Burr Formation": 0.6, "Surface Cracks": 0.12 },
  "Fixture Misalignment": { "Surface Scratches": 0.9, "Dimensional Deviation": 0.65, "Burr Formation": 0.12, "Surface Cracks": 0.05 },
  "Incorrect Machining Parameters": { "Surface Scratches": 0.45, "Dimensional Deviation": 0.35, "Burr Formation": 0.9, "Surface Cracks": 0.4 },
  "Material Inconsistency": { "Surface Scratches": 0.15, "Dimensional Deviation": 0.2, "Burr Formation": 0.8, "Surface Cracks": 0.75 },
  "Coolant-Related Issue": { "Surface Scratches": 0.4, "Dimensional Deviation": 0.25, "Burr Formation": 0.15, "Surface Cracks": 0.9 },
  "Measurement Variation": { "Surface Scratches": 0.3, "Dimensional Deviation": 0.8, "Burr Formation": 0.05, "Surface Cracks": 0.05 },
  [UNMODELLED]: { "Surface Scratches": 0.85, "Dimensional Deviation": 0.1, "Burr Formation": 0.15, "Surface Cracks": 0.1 },
};
