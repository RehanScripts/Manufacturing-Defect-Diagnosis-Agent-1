import { BadgeCheck, Download, Eye, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import CorrectiveActionPanel from "@/components/investigation/CorrectiveActionPanel";
import MonitoringPanel from "@/components/investigation/MonitoringPanel";
import { UNMODELLED } from "@/sim/spec";
import { canClose, groundTruth } from "@/sim/engine";
import { downloadReport } from "@/lib/report";
import { useCaseActivity, useInvestigation } from "@/lib/store";

export default function StepCorrectiveAction({ item, goToStep }) {
  const { state, closeCase, reopenCase } = useInvestigation();
  const { busy } = useCaseActivity(item.id);
  const closed = item.status === "Closed";
  const failed = item.effectiveness?.result === "Ineffective";
  const truth = closed ? groundTruth(state, item) : null;
  const correct = truth?.cause === item.diagnosis?.primary;

  return (
    <div className="space-y-4">
      <CorrectiveActionPanel item={item} />
      <MonitoringPanel item={item} />

      {closed && (
        <div className={`rounded-xl border p-4 ${correct ? "border-emerald-200 bg-emerald-50/70" : "border-red-200 bg-red-50/70"}`}>
          <h3 className="flex items-center gap-1.5 font-heading text-[13px] font-semibold text-foreground">
            <Eye className="h-3.5 w-3.5" /> What was really wrong
          </h3>
          <p className="mt-1 text-[12.5px] leading-relaxed text-foreground">
            {truth.cause === UNMODELLED ? (
              <>
                The parts were damaged in <strong>handling</strong>, a cause the agent has no model for.{" "}
              </>
            ) : (
              <>
                The simulator had hidden <strong>{truth.cause.toLowerCase()}</strong> in this machine.{" "}
              </>
            )}
            {correct
              ? item.attempts.length
                ? `The investigation found it after ${item.attempts.length} fix${item.attempts.length === 1 ? "" : "es"} that did not work.`
                : item.diagnosis.assigned
                  ? "The senior engineer assigned the right cause."
                  : truth.cause === UNMODELLED
                  ? "Handing the case to a person was the right call."
                  : "The diagnosis was right the first time."
              : `The approved cause was ${item.diagnosis.primary.toLowerCase()}, so the diagnosis was wrong.`}
          </p>
        </div>
      )}

      <div className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-heading text-[13px] font-semibold text-[#0B2138]">{failed ? "The fix did not work" : "Closing the case"}</h3>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">
            {closed
              ? "This case is closed. The audit trail keeps every step."
              : failed
                ? "Reopen the case. The agent counts the failed fix as evidence against this cause and looks again."
                : canClose(item)
                  ? "Monitoring is complete. Closing also reveals the simulator's hidden fault."
                  : "Possible after three monitoring batches."}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button variant="outline" onClick={() => downloadReport(state, item)}>
            <Download className="mr-1.5 h-3.5 w-3.5" /> Download report
          </Button>
          {closed ? null : failed ? (
            <Button
              disabled={busy}
              onClick={() => {
                reopenCase(item.id);
                toast.info("Investigation reopened");
                goToStep(6);
              }}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reopen investigation
            </Button>
          ) : (
            <Button
              disabled={!canClose(item) || busy}
              onClick={() => {
                closeCase(item.id);
                toast.success("Investigation closed");
              }}
            >
              <BadgeCheck className="mr-1.5 h-4 w-4" /> Close investigation
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
