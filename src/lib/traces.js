/**
 * The lines shown in the "Agent activity" panel. Each builder receives the case before and
 * after the step, so every line reports something that was actually computed.
 */
import { getCheck } from "@/sim/checks";
import { gainText, observationsOf } from "@/sim/engine";

const line = (label, state = "completed") => ({ label, result: state });

export const TRACES = {
  vision: (_, after) => {
    const { vision } = after;
    return [
      line(vision.method === "template" ? "Loaded a 480 × 320 px inspection image" : "Loaded the uploaded photo"),
      line(vision.method === "template" ? "Aligned the part and subtracted the nominal drawing" : "Searched for thin line-like marks in 16 directions"),
      line(vision.findings[0]),
      line(vision.category ? `Classified as ${vision.category.toLowerCase()}, ${Math.round(vision.confidence * 100)}%` : "No defect pattern above the threshold"),
    ];
  },
  evidence: (_, after) => {
    const sources = Array.from(new Set(after.evidence.map((e) => e.sourceType)));
    return sources.map((source) => {
      const records = after.evidence.filter((e) => e.sourceType === source);
      const missing = records.filter((e) => e.status === "Missing");
      return missing.length
        ? line(`${source}: ${records.length - missing.length} found, ${missing.length} missing`, "failed")
        : line(`${source}: ${records.length} record${records.length === 1 ? "" : "s"}`);
    });
  },
  hypotheses: (_, after) => {
    const [top, second] = after.hypotheses;
    const clue = top.supporting[0];
    return [
      line(`Loaded prior odds for ${after.defectCategory.toLowerCase()}`),
      line(`Weighed ${observationsOf(after).length} observations against ${after.hypotheses.length} hypotheses`),
      line(clue ? `Strongest clue for ${top.name.toLowerCase()}: ${clue.label.toLowerCase()}` : "No single record stands out"),
      line(`${top.name} ${top.confidence}%, ${second.name.toLowerCase()} ${second.confidence}%`),
    ];
  },
  check: (before) => {
    const { options } = before.recommended;
    const best = getCheck(options[0].id);
    return [
      line(`Simulated the possible outcomes of ${options.length} open checks`),
      ...options.slice(0, 3).map((o) => line(`${o.id} ${getCheck(o.id).name}: ${o.gain.toFixed(2)} bits, ${o.minutes} min`)),
      line(`Chose ${best.id}: ${gainText(options[0].gain)}`),
    ];
  },
  result: (before, after) => {
    const done = after.checks.find((c) => c.status === "completed" && before.checks.find((b) => b.id === c.id).status !== "completed");
    const [top] = after.hypotheses;
    const was = before.hypotheses.find((h) => h.name === top.name);
    return [
      line(done.result.finding),
      line(`Updated all ${after.hypotheses.length} hypotheses with the result`),
      line(`${top.name}: ${was.confidence}% before, ${top.confidence}% now`),
      line(after.escalation ? `Stopped: ${after.escalation.reason.toLowerCase()}` : after.diagnosis.status, after.escalation ? "failed" : "completed"),
    ];
  },
};
