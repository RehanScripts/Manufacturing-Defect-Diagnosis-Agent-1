import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Lock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import DefectForm from "@/components/investigation/DefectForm";
import VisualInspectionPanel from "@/components/investigation/VisualInspectionPanel";
import { reportLocked } from "@/sim/engine";
import { useInvestigation } from "@/lib/store";

export default function StepReportDefect({ item, goToStep }) {
  const { updateReport, deleteDraft } = useInvestigation();
  const navigate = useNavigate();
  const draft = item.status === "Draft";

  if (reportLocked(item)) {
    return (
      <div className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
        <VisualInspectionPanel item={item} />
        <div className="panel h-fit p-4 sm:p-5">
          <h2 className="flex items-center gap-1.5 font-heading text-[14px] font-semibold text-[#0B2138]">
            <Lock className="h-3.5 w-3.5" /> Defect report
          </h2>
          <p className="mt-2 text-[12.5px] leading-relaxed text-foreground">{item.description}</p>
          <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
            {item.sandbox
              ? "The report is locked because evidence has been collected for it."
              : "This report was filled in by the quality alarm on the production line."}
          </p>
          <Button className="mt-4" onClick={() => goToStep(2)}>
            Go to visual inspection <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <DefectForm
        initial={item}
        submitLabel={draft ? "Start Investigation" : "Save and continue"}
        onSubmit={(form) => {
          updateReport(item.id, form);
          toast.success("Defect report saved");
          goToStep(2);
        }}
        onSaveDraft={
          draft
            ? (form) => {
                updateReport(item.id, form, { draft: true });
                toast.success("Draft saved");
              }
            : undefined
        }
      />
      {draft && (
        <Button
          variant="ghost"
          size="sm"
          className="text-red-700 hover:bg-red-50 hover:text-red-700"
          onClick={() => {
            navigate({ to: "/cases", search: {} });
            deleteDraft(item.id);
            toast.info("Draft deleted");
          }}
        >
          <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete this draft
        </Button>
      )}
    </div>
  );
}
