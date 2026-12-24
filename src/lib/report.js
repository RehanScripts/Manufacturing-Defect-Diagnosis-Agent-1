/** Case report as Markdown, for the "Download report" button. */
import { getCheck } from "@/sim/checks";
import { groundTruth } from "@/sim/engine";
import { formatDateTime, formatPercent } from "@/lib/format";

const cell = (text) => String(text).replace(/\|/g, "/").replace(/\s+/g, " ");
const table = (head, rows) => [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n");

export function caseReport(state, item) {
  const parts = [
    `# ${item.id} · ${item.defectCategory}`,
    `Simulated investigation. Not a production record.`,
    table(
      ["Field", "Value"],
      [
        ["Component", `${item.component} ${item.componentId}`],
        ["Batch and machine", `${item.batchId} on ${item.machineId}`],
        ["Severity", item.severity],
        ["Status", item.status],
        ["Engineer", item.engineer],
        ["Opened", formatDateTime(item.createdAt)],
        ["Closed", item.closedAt ? formatDateTime(item.closedAt) : "open"],
      ]
    ),
    item.description,
  ];
  if (item.vision) parts.push("## Visual inspection", item.vision.findings.map((f) => `- ${f}`).join("\n"));
  if (item.evidence.length)
    parts.push(
      "## Evidence",
      table(["ID", "Source", "Finding", "Status"], item.evidence.map((e) => [e.id, e.sourceType, e.finding, item.evidenceReviews[e.id] === "Excluded" ? "Excluded" : e.status]))
    );
  if (item.hypotheses.length) parts.push("## Hypotheses", table(["Cause", "Confidence"], item.hypotheses.map((h) => [h.name, `${h.confidence}%`])));
  const checks = item.checks.filter((c) => c.result);
  if (checks.length) parts.push("## Diagnostic checks", checks.map((c) => `- **${c.id} ${getCheck(c.id).name}:** ${c.result.finding} (${c.result.outcome.toLowerCase()}${c.result.manual ? ", entered by hand" : ""})`).join("\n"));
  if (item.diagnosisReview?.state === "approved") parts.push("## Diagnosis", `**${item.diagnosis.primary}**, approved by ${item.diagnosisReview.by}. ${item.diagnosis.summary}`);
  if (item.attempts.length) parts.push("## Earlier attempts", item.attempts.map((a) => `- ${a.cause}: ${a.effectiveness.rationale}`).join("\n"));
  if (item.actions.length) parts.push("## Corrective actions", table(["Action", "Owner", "Status"], item.actions.map((a) => [a.description, a.owner, a.status])));
  if (item.monitoring.length) parts.push("## Monitoring", table(["Batch", "Inspected", "Defects", "Rate", "Result"], item.monitoring.map((m) => [m.batchId, m.inspections, m.defects, formatPercent(m.rate), m.result])));
  if (item.effectiveness) parts.push(`**${item.effectiveness.result}.** ${item.effectiveness.rationale}`);
  if (item.status === "Closed") parts.push("## Simulator ground truth", `Hidden fault: ${groundTruth(state, item)?.cause ?? "none"}.`);
  parts.push("## Timeline", item.timeline.map((t) => `- ${formatDateTime(t.at)} · ${t.title} (${t.actor}): ${t.detail}`).join("\n"));
  return `${parts.filter(Boolean).join("\n\n")}\n`;
}

export function downloadReport(state, item) {
  const url = URL.createObjectURL(new Blob([caseReport(state, item)], { type: "text/markdown" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${item.id}-report.md`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
