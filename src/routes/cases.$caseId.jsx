import { useCallback, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { FastForward, History, SearchX, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import CaseHeader from "@/components/investigation/CaseHeader";
import InvestigationStepper from "@/components/investigation/InvestigationStepper";
import AgentActivityPanel from "@/components/investigation/AgentActivityPanel";
import EscalationAlert from "@/components/investigation/EscalationAlert";
import InvestigationTimeline from "@/components/investigation/InvestigationTimeline";
import StepReportDefect from "@/components/investigation/steps/StepReportDefect";
import StepVisualInspection from "@/components/investigation/steps/StepVisualInspection";
import StepEvidenceRetrieval from "@/components/investigation/steps/StepEvidenceRetrieval";
import StepRootCause from "@/components/investigation/steps/StepRootCause";
import StepDiagnosticCheck from "@/components/investigation/steps/StepDiagnosticCheck";
import StepDiagnosis from "@/components/investigation/steps/StepDiagnosis";
import StepCorrectiveAction from "@/components/investigation/steps/StepCorrectiveAction";
import { getCase } from "@/sim/engine";
import { useCaseActivity, useInvestigation } from "@/lib/store";

export const Route = createFileRoute("/cases/$caseId")({
  validateSearch: (search) => {
    const step = Number(search.step);
    return step >= 1 && step <= 7 ? { step } : {};
  },
  component: CaseDetailPage,
  head: ({ params }) => ({ meta: [{ title: `${params.caseId} — Manufacturing Quality AI` }] }),
});

const STEPS = [
  StepReportDefect,
  StepVisualInspection,
  StepEvidenceRetrieval,
  StepRootCause,
  StepDiagnosticCheck,
  StepDiagnosis,
  StepCorrectiveAction,
];

function CaseDetailPage() {
  const { caseId } = Route.useParams();
  const { step } = Route.useSearch();
  const navigate = useNavigate();
  const { state, startAuto, stopAuto } = useInvestigation();
  const { busy, auto } = useCaseActivity(caseId);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const item = getCase(state, caseId);

  const goToStep = useCallback(
    (next) => navigate({ to: "/cases/$caseId", params: { caseId }, search: { step: next }, replace: true }),
    [navigate, caseId]
  );

  if (!item) {
    return (
      <div className="panel p-10 text-center">
        <SearchX className="mx-auto h-6 w-6 text-muted-foreground" />
        <p className="mt-2 font-heading text-[15px] font-semibold text-foreground">Case not found</p>
        <p className="mt-1 text-[12px] text-muted-foreground">{caseId} does not exist in this browser. A reset may have removed it.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/cases" search={{}}>
            All cases
          </Link>
        </Button>
      </div>
    );
  }

  // Step 3 opens as soon as the image is analyzed, step 4 as soon as there are hypotheses.
  const unlocked = item.vision ? Math.max(item.stage, 3) : item.stage;
  const current = step && step <= unlocked ? step : item.stage;
  const StepComponent = STEPS[current - 1];
  const canAuto = !["Draft", "Closed"].includes(item.status) && !item.escalation;

  return (
    <div className="space-y-4">
      <CaseHeader item={item}>
        {auto ? (
          <Button size="sm" variant="outline" onClick={() => stopAuto(item.id)}>
            <Square className="mr-1.5 h-3 w-3" /> Stop auto-run
          </Button>
        ) : (
          canAuto && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => startAuto(item.id, goToStep)} title="A simulated engineer accepts every proposal of the agent">
              <FastForward className="mr-1.5 h-3.5 w-3.5" /> Auto-run
            </Button>
          )
        )}
      </CaseHeader>
      <InvestigationStepper stage={unlocked} closed={item.status === "Closed"} current={current} onSelect={goToStep} escalated={Boolean(item.escalation)} />
      <EscalationAlert item={item} goToStep={goToStep} />
      <AgentActivityPanel caseId={item.id} step={current} />
      <StepComponent key={`${item.id}-${current}`} item={item} goToStep={goToStep} />

      <section className="panel">
        <button type="button" aria-expanded={timelineOpen} onClick={() => setTimelineOpen((v) => !v)} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left">
          <span className="flex items-center gap-2">
            <History className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-heading text-[12.5px] font-semibold text-[#0B2138]">Case timeline</span>
            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{item.timeline.length} event{item.timeline.length === 1 ? "" : "s"}</span>
          </span>
          <span className="text-[11px] text-[#2563EB]">{timelineOpen ? "Hide" : "Show"}</span>
        </button>
        {timelineOpen && (
          <div className="border-t border-border px-4 py-4">
            <InvestigationTimeline events={item.timeline} />
          </div>
        )}
      </section>
    </div>
  );
}
