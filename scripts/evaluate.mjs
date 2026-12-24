/**
 * Prints the numbers quoted in the README.
 *   npm run evaluate            20,000 diagnosis cases and 1,000 images
 */
import { evaluateAgent } from "../src/sim/evaluate.js";
import { createRng } from "../src/sim/rng.js";
import { DEFECT_CATEGORIES } from "../src/sim/spec.js";
import { renderInspection } from "../src/sim/image.js";
import { inspectAgainstTemplate } from "../src/sim/vision.js";

const cases = Number(process.argv[2] || 20000);
const images = Number(process.argv[3] || 200);
const pct = (v) => (v === null ? "-" : `${(v * 100).toFixed(1)}%`);

const r = evaluateAgent(cases);
console.log(`Diagnosis, ${cases} cases`);
console.table({
  "records only": { correct: pct(r.accuracy.evidenceOnly), "checks per case": "0" },
  "agent's choice of checks": { correct: pct(r.accuracy.guided), "checks per case": r.checks.guided.toFixed(2) },
  "random checks": { correct: pct(r.accuracy.random), "checks per case": r.checks.random.toFixed(2) },
});
console.log(`Handed to a person: ${pct(r.escalated)}. Correct among the rest: ${pct(r.approvedAccuracy)}.`);
console.table(r.calibration.map((b) => ({ "stated confidence": pct(b.confidence), "actually correct": pct(b.accuracy), cases: b.n })));

const table = {};
for (const category of [...DEFECT_CATEGORIES, null]) {
  const row = { correct: 0, missed: 0, "wrong type": 0 };
  for (let i = 0; i < images; i += 1) {
    const severity = createRng("image-severity", i).uniform(0.35, 1);
    const found = inspectAgainstTemplate(renderInspection({ seed: `evaluation-${category}-${i}`, category, severity })).category;
    if (found === category) row.correct += 1;
    else if (found === null) row.missed += 1;
    else row["wrong type"] += 1;
  }
  table[category ?? "Good part"] = row;
}
console.log(`Visual inspection, ${images} simulated images per type`);
console.table(table);
