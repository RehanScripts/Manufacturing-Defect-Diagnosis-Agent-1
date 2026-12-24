import { AlertTriangle, ArrowRight, Info, Loader2, Play, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/common/StatusBadge";
import VisualInspectionPanel from "@/components/investigation/VisualInspectionPanel";
import { VISION_TRUST, reportLocked, visionDisagrees } from "@/sim/engine";
import { useCaseActivity, useInvestigation } from "@/lib/store";

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-0">
      <span className="text-[11.5px] text-muted-foreground">{label}</span>
      <span className="text-right text-[12px] font-medium text-foreground">{value}</span>
    </div>
  );
}

export default function StepVisualInspection({ item, goToStep }) {
  const { runVision, applyDetectedCategory } = useInvestigation();
  const { busy } = useCaseActivity(item.id);
  const { vision } = item;
  const mismatch = visionDisagrees(item) && !reportLocked(item);
  const unsure = vision?.category && vision.confidence < VISION_TRUST;

  return (
    <div className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
      <VisualInspectionPanel item={item} />

      <div className="space-y-4">
        <div className="panel p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-heading text-[14px] font-semibold tracking-[-0.01em] text-[#0B2138]">Visual inspection</h2>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                Works on the pixels alone. The detector is not told what was reported.
              </p>
            </div>
            <StatusBadge value={vision ? "Completed" : "Pending"} />
          </div>

          {!vision && (
            <Button className="mt-4" disabled={busy} onClick={() => runVision(item.id)}>
              {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Play className="mr-1.5 h-4 w-4" />}
              {busy ? "Analyzing…" : "Run visual inspection"}
            </Button>
          )}

          {vision && (
            <>
              <div className="mt-3">
                <Row label="Reported defect" value={item.defectCategory} />
                <Row label="Detected in the image" value={vision.category ?? "Nothing found"} />
                {vision.category && (
                  <Row
                    label="Detector confidence"
                    value={
                      <span className="inline-flex items-center gap-2">
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                          <span className="block h-full rounded-full bg-[#2563EB]" style={{ width: `${vision.confidence * 100}%` }} />
                        </span>
                        <span className="num">{Math.round(vision.confidence * 100)}%</span>
                      </span>
                    }
                  />
                )}
                {vision.severity && <Row label="Severity from the image" value={<StatusBadge value={vision.severity} />} />}
              </div>
              <ul className="mt-3 space-y-1.5">
                {vision.findings.map((finding) => (
                  <li key={finding} className="flex gap-2 text-[12px] leading-relaxed text-foreground">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#2563EB]" />
                    {finding}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {mismatch && (
          <div className="rounded-lg border border-red-200 bg-red-50/70 p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-red-800">
              <AlertTriangle className="h-3.5 w-3.5" /> The image does not match the report
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-red-900/80">
              Reported as {item.defectCategory.toLowerCase()}, but the image shows {vision.category.toLowerCase()}. The category sets
              the starting odds, so a wrong one misleads the whole investigation.
            </p>
            <Button
              size="sm"
              className="mt-2"
              onClick={() => {
                applyDetectedCategory(item.id);
                toast.success("Category corrected", { description: vision.category });
              }}
            >
              Use {vision.category.toLowerCase()}
            </Button>
          </div>
        )}

        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
          <p className="flex gap-2 text-[11.5px] leading-relaxed text-amber-900">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
            {unsure
              ? "The detector is not sure enough to correct the report, so the reported category is kept."
              : "The image shows what the defect is, not why it happened. The cause needs production evidence."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={!vision || busy} onClick={() => goToStep(3)}>
            {mismatch ? "Keep the report and continue" : "Continue to evidence"}
            <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
          {vision && (
            <Button variant="ghost" size="sm" onClick={() => runVision(item.id)} disabled={busy}>
              <ScanLine className="mr-1.5 h-3.5 w-3.5" /> Run again
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
