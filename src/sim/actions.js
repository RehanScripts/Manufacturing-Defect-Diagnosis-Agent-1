/**
 * Corrective action templates and the statistics that decide whether an action worked.
 *
 * `kind: "remedy"` actions physically change the machine. When all of them are complete and
 * the approved root cause is the real one, the hidden fault is gone. If the diagnosis was
 * wrong, the machine stays faulty and the monitoring batches will show it.
 */
import { ALARM_RATE, TARGET_RATE, UNMODELLED } from "./spec.js";

const a = (kind, description, owner, priority, dueDays, verification) => ({ kind, description, owner, priority, dueDays, verification });
const monitor = (what) =>
  a("monitor", `Monitor the next three production batches for ${what}.`, "R. Deshmukh", "Medium", 10, "Three batches with defect counts");

export const ACTION_TEMPLATES = {
  "Tool Wear": [
    a("remedy", "Replace the finishing insert and cut the change interval to 200 cycles.", "M. Fernandes", "High", 2, "Tool change register with the new interval"),
    a("support", "Add a tool geometry check every 40 parts.", "P. Joshi", "Medium", 5, "First week of in-process check sheets"),
    a("support", "Run a first-piece inspection after the tool change.", "A. Kulkarni", "High", 2, "Signed first-piece record"),
    monitor("recurrence"),
  ],
  "Fixture Misalignment": [
    a("remedy", "Realign the machining fixture to the 0.02 mm limit and record the indicator reading.", "M. Fernandes", "High", 2, "Dial indicator sweep record"),
    a("remedy", "Re-torque the rear clamps and verify 4.0 ± 0.2 kN clamping force.", "M. Fernandes", "High", 2, "Clamp force sheet"),
    a("support", "Inspect the mounting surface for fretting and debris.", "P. Joshi", "Medium", 4, "Mounting surface checklist"),
    monitor("recurrence"),
  ],
  "Incorrect Machining Parameters": [
    a("remedy", "Restore the validated 0.15 mm/rev feed and lock out the local override.", "S. Iyer", "High", 2, "Program export showing the locked setpoint"),
    a("support", "Re-qualify the program against the process window.", "M. Fernandes", "High", 6, "Qualification run report"),
    monitor("recurrence"),
  ],
  "Material Inconsistency": [
    a("remedy", "Quarantine the remaining stock of the lot and release a verified lot.", "S. Iyer", "High", 1, "Quarantine tag and stock record"),
    a("support", "Add an incoming hardness test for this supplier.", "P. Joshi", "Medium", 8, "Updated incoming inspection plan"),
    monitor("recurrence"),
  ],
  "Coolant-Related Issue": [
    a("remedy", "Restore coolant concentration to 8–10% and clear the nozzles.", "S. Iyer", "High", 1, "Refractometer reading at the nozzle"),
    a("support", "Move the concentration check from weekly to every shift.", "P. Joshi", "Medium", 4, "Shift log for the first week"),
    monitor("recurrence"),
  ],
  "Measurement Variation": [
    a("remedy", "Recalibrate the gauge against the reference masters and repeat the R&R study.", "A. Kulkarni", "High", 3, "R&R report below 30% of tolerance"),
    a("support", "Re-inspect retained parts with the recalibrated gauge.", "A. Kulkarni", "Medium", 5, "Repeat inspection record"),
    monitor("recurrence"),
  ],
  [UNMODELLED]: [
    a("remedy", "Contain the process and audit handling, racking and transfer between stations.", "M. Fernandes", "Critical", 1, "Signed handling audit with the finding"),
    a("support", "Write the new failure mode into the knowledge base.", "S. Iyer", "Medium", 7, "Reviewed knowledge item"),
    monitor("recurrence"),
  ],
};

export function draftActions(cause, now) {
  return ACTION_TEMPLATES[cause].map((t, i) => ({
    id: `CA-${i + 1}`,
    kind: t.kind,
    description: t.description,
    owner: t.owner,
    priority: t.priority,
    dueDate: new Date(new Date(now).getTime() + t.dueDays * 86400000).toISOString(),
    status: "Not Started",
    verification: t.verification,
  }));
}

export const isDone = (action) => action.status === "Completed" || action.status === "Verified";

const logFactorial = (() => {
  const cache = [0];
  return (n) => {
    for (let i = cache.length; i <= n; i += 1) cache[i] = cache[i - 1] + Math.log(i);
    return cache[n];
  };
})();
const logChoose = (n, k) => logFactorial(n) - logFactorial(k) - logFactorial(n - k);

/** One-sided Fisher exact test: chance of `afterDefects` or fewer if nothing had improved. */
export function fisherImprovement({ beforeN, beforeDefects, afterN, afterDefects }) {
  const total = beforeN + afterN;
  const defects = beforeDefects + afterDefects;
  let p = 0;
  for (let k = Math.max(0, defects - beforeN); k <= afterDefects; k += 1) {
    p += Math.exp(logChoose(afterN, k) + logChoose(beforeN, defects - k) - logChoose(total, defects));
  }
  return Math.min(1, p);
}

export function assessEffectiveness({ beforeN, beforeDefects, afterN, afterDefects }) {
  const before = beforeDefects / beforeN;
  const after = afterDefects / afterN;
  const p = fisherImprovement({ beforeN, beforeDefects, afterN, afterDefects });
  const improved = p < 0.05;
  const onTarget = after <= TARGET_RATE;
  // The first batch was picked because it was bad, so the next ones look better by luck alone.
  // A rate that would still raise an alarm is therefore never an improvement worth accepting.
  const stillAlarming = after >= ALARM_RATE;
  let result = "Ineffective";
  if (!stillAlarming && improved) result = onTarget ? "Effective" : "Partially Effective";
  else if (onTarget) result = "Insufficient Data";
  const change = `Defect rate went from ${(before * 100).toFixed(1)}% (${beforeDefects} of ${beforeN}) to ${(after * 100).toFixed(1)}% (${afterDefects} of ${afterN}).`;
  const reading = {
    Effective: "It is on target and the drop is too large to be chance",
    "Partially Effective": "The drop is real but the rate is still above the 4% target",
    "Insufficient Data": "It is on target, but the drop could still be chance",
    Ineffective: "The defect is still there, so the approved root cause is probably wrong",
  }[result];
  return { result, p, before, after, rationale: `${change} ${reading} (Fisher exact p ${p < 0.001 ? "< 0.001" : `= ${p.toFixed(3)}`}).` };
}
