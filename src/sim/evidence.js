/**
 * Turns the signals recorded for a batch into the evidence records an engineer reads.
 */
import { CAUSES, LIMITS } from "./spec.js";
import { feedFromDeviation } from "./plant.js";
import { SIGNALS, classifySeries, observeBatch } from "./signals.js";
import { likelihoodRatio, modelMeta, posterior, ranked } from "./inference.js";

const pct = (v) => `${Math.round(v * 100)}%`;

export const PROCEDURES = {
  "Surface Scratches": {
    name: "QP-114 · Surface defect inspection",
    ref: "Rev. 6 · Section 4.2",
    text: "Inspect under 500–750 lux diffuse light at a 45° viewing angle. The procedure sets no acceptance limit for cosmetic scratches on non-sealing faces.",
  },
  "Dimensional Deviation": {
    name: "QP-126 · Bore gauging",
    ref: "Rev. 4 · Section 5.1",
    text: "Bore size is accepted at ±10 µm. Size data is only conclusive when the gauge study is current and R&R is below 30% of tolerance.",
  },
  "Burr Formation": {
    name: "QP-121 · Burr acceptance criteria",
    ref: "Rev. 3 · Section 6.1",
    text: "Burr height above 0.05 mm on a sealing face is a reject. 0.10 mm is allowed on non-functional edges.",
  },
  "Surface Cracks": {
    name: "QP-140 · Crack detection and disposition",
    ref: "Rev. 2 · Section 3.4",
    text: "Any crack on a structural surface needs quarantine, penetrant confirmation and a senior engineer's disposition. The agent may not dispose of a crack case.",
  },
};

const DESCRIBE = {
  vibration: (v, level, b) => ({
    sourceType: "Machine Logs",
    name: `${b.machineId} spindle vibration`,
    finding:
      level === "normal"
        ? `Spindle vibration averaged ${v.toFixed(1)} mm/s, within the ${LIMITS.vibration.toFixed(1)} mm/s limit.`
        : `Spindle vibration averaged ${v.toFixed(1)} mm/s against a ${LIMITS.vibration.toFixed(1)} mm/s limit.`,
    detail: "Vibration rises with a loose or offset fixture and, less strongly, with a worn cutting edge or a wrong feed.",
  }),
  spindleLoad: (v, level, b) => ({
    sourceType: "Machine Logs",
    name: `${b.machineId} spindle load`,
    finding: `Average spindle load ${Math.round(v)}% of the validated baseline (${level}).`,
    detail: "A dull edge or a high feed needs more cutting force; soft material or a low feed needs less.",
  }),
  toolOverdue: (v) => ({
    sourceType: "Maintenance Records",
    name: "Tool change register",
    finding:
      v > 0
        ? `The finishing insert ran ${v} cycles past its ${LIMITS.toolInterval}-cycle change interval.`
        : `The finishing insert had ${-v} cycles left in its ${LIMITS.toolInterval}-cycle interval.`,
    detail: "Overdue tools are common and often still sharp. The register records cycles, not the actual wear.",
  }),
  feedTrace: (v) => ({
    sourceType: "Production Records",
    name: "Process parameter trace",
    finding: `Commanded feed averaged ${feedFromDeviation(v).toFixed(3)} mm/rev against the validated 0.12–0.18 mm/rev window.`,
    detail: "The historian stores the commanded feed. An override set at the machine does not appear in this record.",
  }),
  coolantLog: (v) => ({
    sourceType: "Machine Logs",
    name: "Weekly coolant log",
    finding: `Coolant concentration logged at ${v.toFixed(1)}% against the 8–10% specification.`,
    detail: "One reading per week. It may have been taken before the problem started.",
  }),
  hardnessCert: (v) => ({
    sourceType: "Material Reports",
    name: "Supplier hardness certificate",
    finding: `Lot certificate states ${v.toFixed(1)} HRB against the 88–95 HRB specification.`,
    detail: "The certificate covers the lot as shipped, not the parts that were machined.",
  }),
  boreSeries: (v) => {
    const { level, sd, change } = classifySeries(v);
    const size = `${Math.abs(change).toFixed(0)} µm`;
    return {
      sourceType: "Production Records",
      name: "Bore size trend, 24 parts",
      finding: {
        stable: `Bore size stayed stable through the batch (spread ±${sd.toFixed(1)} µm).`,
        drift: `Bore size drifted steadily by ${size} from the first part to the last.`,
        step: `Bore size jumped by ${size} part-way through the batch.`,
        scatter: `Bore readings are scattered with no pattern (spread ±${sd.toFixed(1)} µm).`,
      }[level],
      detail: "A steady drift is typical of a wearing edge, a sudden jump of something that moved, and pure scatter of a gauge problem.",
      series: v,
    };
  },
  gaugeStudyDays: (v) => ({
    sourceType: "Maintenance Records",
    name: "Gauge study record",
    finding: `Last gauge R&R study was ${v} days ago (interval 365 days).`,
    detail: "An old study does not prove the gauge is wrong. It only means nobody has checked.",
  }),
  fixtureCalMonths: (v) => ({
    sourceType: "Maintenance Records",
    name: "Fixture calibration record",
    finding: `Last fixture calibration was ${v} months ago (interval 12 months).`,
    detail: "Calibration age is weak evidence by itself. Only a fresh sweep shows the present alignment.",
  }),
};

const MISSING = {
  feedTrace: {
    sourceType: "Production Records",
    name: "Process parameter trace",
    finding: "The process parameter trace for this batch is not on file.",
    detail: "Without it the feed rate cannot be judged from records. A direct feed measurement (CHK-03) closes the gap.",
  },
};

/** Strongest pull, in bits, that an observation has on any single hypothesis. */
export function strengthBits(category, observation) {
  return Math.max(...CAUSES.map((c) => Math.abs(Math.log2(likelihoodRatio(category, observation, c)))));
}

/** Records for a batch, plus the machine's history and the governing procedure. */
export function buildEvidence(batch, category, now, relatedCases = []) {
  const tag = batch.id.replace(/^B-/, "");
  const levels = observeBatch(batch);
  const records = [];
  const push = (record) =>
    records.push({ id: `EVD-${tag}-${String(records.length + 1).padStart(2, "0")}`, batchId: batch.id, timestamp: batch.at ?? now, ...record });

  for (const key of Object.keys(SIGNALS)) {
    if (key === "machine") continue;
    const level = levels[key];
    if (level === null) {
      push({ key, level: null, ...MISSING[key], reference: `Batch ${batch.id}`, relevance: null, status: "Missing" });
      continue;
    }
    const bits = strengthBits(category, { key, level });
    push({
      key,
      level,
      ...DESCRIBE[key](batch.signals[key], level, batch),
      reference: `Batch ${batch.id} · ${batch.machineId}`,
      relevance: Math.min(98, Math.round(100 * (1 - 2 ** -bits))),
      status: bits >= 1 ? "Relevant" : "Inconclusive",
    });
  }

  const history = { key: "machine", level: batch.machineId };
  const [lead, next] = ranked(posterior(category, [history]));
  const bits = strengthBits(category, history);
  push({
    ...history,
    sourceType: "Historical Cases",
    name: `${category} history on ${batch.machineId}`,
    reference: `Reference library · ${modelMeta.alarms.toLocaleString("en-US")} simulated cases`,
    finding: `In the reference library, ${category.toLowerCase()} on ${batch.machineId} traced to ${lead.cause.toLowerCase()} in ${pct(lead.probability)} of cases and to ${next.cause.toLowerCase()} in ${pct(next.probability)}.`,
    detail: relatedCases.length
      ? `Closed cases in this workspace on the same machine: ${relatedCases.map((c) => `${c.id} (${c.diagnosis.primary})`).join(", ")}.`
      : "No closed case in this workspace on the same machine yet.",
    relevance: Math.min(98, Math.round(100 * (1 - 2 ** -bits))),
    status: bits >= 1 ? "Relevant" : "Inconclusive",
  });

  const procedure = PROCEDURES[category];
  push({
    key: null,
    level: null,
    sourceType: "Quality Procedures",
    name: procedure.name,
    reference: procedure.ref,
    batchId: null,
    finding: procedure.text,
    detail: "Procedures set the rules for the investigation. They do not make any cause more or less likely.",
    relevance: 0,
    status: "Reference",
  });
  return records.sort((a, b) => (b.relevance ?? 99.5) - (a.relevance ?? 99.5));
}
