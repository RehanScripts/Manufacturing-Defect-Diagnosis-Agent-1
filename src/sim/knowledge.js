/** Reference texts: what each cause means, and the knowledge base articles. */
import { UNMODELLED } from "./spec.js";
import { POLICY } from "./inference.js";

export const CAUSE_INFO = {
  "Tool Wear": {
    summary: "A worn cutting edge changes the contact geometry and rubs instead of cutting.",
    rationale: "Expected signs: a steady drift in bore size, higher spindle load, a tool past its change interval.",
  },
  "Fixture Misalignment": {
    summary: "The part sits slightly off, so it vibrates and touches where it should not.",
    rationale: "Expected signs: high vibration, or a sudden jump in bore size when something in the fixture moved.",
  },
  "Incorrect Machining Parameters": {
    summary: "Feed outside the validated window tears the material or overloads the edge.",
    rationale: "Expected signs: a feed trace near or outside its limits, and burrs. An override at the machine stays invisible in the log.",
  },
  "Material Inconsistency": {
    summary: "Soft or badly treated stock smears at the edges and cracks under load.",
    rationale: "Expected signs: a low hardness certificate, low spindle load, burrs or cracks.",
  },
  "Coolant-Related Issue": {
    summary: "Too little or too weak coolant lets heat build up in the cut.",
    rationale: "Expected signs: a low concentration reading, cracks at the pocket corner, sometimes a thermal size drift.",
  },
  "Measurement Variation": {
    summary: "The gauge or inspection set-up creates the defect on paper, not in the part.",
    rationale: "Expected signs: scattered bore readings with no pattern and an old gauge study.",
  },
  [UNMODELLED]: {
    summary: "None of the causes above. Something the agent has no model for, such as handling damage.",
    rationale: "Gains weight when records and measurements all look normal although the defect is real.",
  },
};

const pct = (v) => `${Math.round(v * 100)}%`;

export const KNOWLEDGE_ITEMS = [
  {
    id: "KB-01",
    name: "Defect taxonomy · Precision Metal Housing",
    category: "Defect Taxonomy",
    description: "The four defect families recorded on the housing, and what separates them.",
    reviewedBy: "S. Iyer",
    body: "Surface Scratches are linear marks that do not change part geometry. Dimensional Deviation is a measured characteristic outside the drawing tolerance. Burr Formation is material left on an edge, above 0.05 mm on a functional face. Surface Cracks are openings that run into the material and are always safety-relevant. Each family has its own typical causes, but none has only one.",
  },
  {
    id: "KB-02",
    name: "Diagnostic procedure · Fixture alignment",
    category: "Diagnostic Procedures",
    description: "Dial indicator sweep of the locating face, with acceptance limit.",
    reviewedBy: "M. Fernandes",
    body: "Clean the locating face and mount a dial indicator on a rigid stand referenced to the machine table. Sweep the full span in two orthogonal directions and record the total indicator reading. Accept at 0.02 mm or less. Then torque-check the rear clamps: reduced torque is a common cause of slow misalignment. File the reading under the fixture ID so trends stay visible across batches.",
  },
  {
    id: "KB-03",
    name: "Inspection standard · Surface finish",
    category: "Inspection Standards",
    description: "Lighting, angle and distance for cosmetic inspection of machined faces.",
    reviewedBy: "A. Kulkarni",
    body: "Inspect under 500–750 lux diffuse light at a 45° viewing angle, 300–400 mm from the surface. Verify the station's lux level once a year and after any lamp change. Scratch depth cannot be judged by eye or from a photo; use a profilometer. Photograph every defect with a scale reference.",
  },
  {
    id: "KB-04",
    name: "Reading the signals · What points where",
    category: "Process Knowledge",
    description: "Which records speak for which cause, and how far they can be trusted.",
    reviewedBy: "P. Joshi",
    body: "Vibration rises most with an offset fixture and less with a worn tool. Bore size tells causes apart by shape: a steady drift suggests wear, a jump suggests something moved, scatter suggests the gauge. Three records are weaker than they look. The tool register counts cycles, not wear. The feed trace stores the commanded value, so a local override is invisible. The hardness certificate covers the lot as shipped. That is why the agent never makes a diagnosis from records alone.",
  },
  {
    id: "KB-05",
    name: "Process knowledge · Coolant concentration",
    category: "Process Knowledge",
    description: "How concentration affects heat, friction and edge life.",
    reviewedBy: "S. Iyer",
    body: "Below 8% friction and heat rise; above 10% the coolant can foam and cool less. Read the concentration with a refractometer at the nozzle, always at the same point. A single low weekly reading is weak evidence. A fresh reading taken during the investigation is strong evidence.",
  },
  {
    id: "KB-06",
    name: "Corrective action guide · Remedies and support actions",
    category: "Corrective Action Guidelines",
    description: "Which actions remove a cause and which only support the fix.",
    reviewedBy: "M. Fernandes",
    body: "A plan needs at least one remedy, the action that physically removes the cause, such as replacing the insert or realigning the fixture. Support actions such as first-piece inspections make the fix safer but do not repair anything. If the remedy is deleted from the plan, or the diagnosis was wrong, the defect comes back during monitoring. Three batches are monitored before a case can close.",
  },
  {
    id: "KB-07",
    name: "Escalation criteria",
    category: "Inspection Standards",
    description: "When the agent has to stop and hand the case to a senior engineer.",
    reviewedBy: "A. Kulkarni",
    body: `The agent stops and escalates in four situations: the defect is a crack; production records are missing; the best explanation stays below ${pct(POLICY.minimum)} and no useful check is left; or "${UNMODELLED}" is the best explanation. The senior engineer can release the case or assign the root cause. The agent can never approve a diagnosis or an action plan.`,
  },
  {
    id: "KB-08",
    name: "Effectiveness · Telling a real improvement from luck",
    category: "Corrective Action Guidelines",
    description: "How three monitoring batches are compared with the original batch.",
    reviewedBy: "P. Joshi",
    body: "The defect rate of the three monitoring batches is compared with the original batch using a one-sided Fisher exact test. Effective means the rate is at or below 4% and the drop is unlikely to be chance (p below 0.05). Partially effective means a real drop to between 4% and the 6% alarm level. Insufficient data means on target, but the drop could be chance. Ineffective means the defect is still there, and the investigation reopens with that result as evidence. A rate that would still raise an alarm always counts as ineffective, even if it dropped: the first batch was investigated because it was unusually bad, so later batches look better by luck alone.",
  },
];
