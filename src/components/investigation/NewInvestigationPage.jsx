import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import PageHeader from "@/components/common/PageHeader";
import DefectForm from "@/components/investigation/DefectForm";
import { useInvestigation } from "@/lib/store";

export default function NewInvestigationPage() {
  const { createCase } = useInvestigation();
  const navigate = useNavigate();

  const handleSubmit = (form) => {
    const caseId = createCase(form);
    toast.success(`Investigation ${caseId} created`, { description: "The visual inspection is ready to run." });
    navigate({ to: "/cases/$caseId", params: { caseId }, search: {} });
  };

  const handleDraft = (form) => {
    const caseId = createCase(form, { draft: true });
    toast.success("Draft saved", { description: caseId });
    navigate({ to: "/cases/$caseId", params: { caseId }, search: {} });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="New investigation · Step 1 of 7"
        title="Report a defect"
        subtitle="Describe a defect by hand. The case runs on its own copy of the machine, so it does not disturb the production line."
      />
      <DefectForm onSubmit={handleSubmit} onSaveDraft={handleDraft} />
    </div>
  );
}