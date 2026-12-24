import { useState } from "react";
import { BadgeCheck, Plus, ThumbsDown, Trash2, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import StatusBadge from "@/components/common/StatusBadge";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import { ENGINEERS } from "@/sim/spec";
import { canUpdateActions, planEditable } from "@/sim/engine";
import { formatDate, fromDateInput, toDateInput } from "@/lib/format";
import { useCaseActivity, useInvestigation } from "@/lib/store";

export const ACTION_STATUSES = ["Not Started", "In Progress", "Completed", "Verified"];
const PRIORITIES = ["Low", "Medium", "High", "Critical"];
export const KIND_LABEL = { remedy: "Removes the cause", support: "Supports the fix", monitor: "Monitoring" };

function Pick({ label, value, options, onChange }) {
  return (
    <div>
      <Label className="mb-1 block text-[10px] uppercase tracking-[0.06em] text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label} className="h-8 text-[11.5px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function ActionStatusSelect({ item, action, disabled }) {
  const { setActionStatus } = useInvestigation();
  if (action.kind === "monitor" || disabled || !canUpdateActions(item)) return <StatusBadge value={action.status} />;
  return (
    <Select value={action.status} onValueChange={(value) => setActionStatus(item.id, action.id, value)}>
      <SelectTrigger aria-label={`Status of ${action.id}`} className="h-7 w-[126px] text-[11px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ACTION_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {status}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function CorrectiveActionPanel({ item }) {
  const { saveActions, approveActions, rejectActions } = useInvestigation();
  const { busy } = useCaseActivity(item.id);
  const [mode, setMode] = useState(null);
  const [reason, setReason] = useState("");
  const { actions } = item;
  const editable = planEditable(item) && !busy;
  const hasRemedy = actions.some((a) => a.kind === "remedy");
  const incomplete = actions.some((a) => !a.description.trim());

  const update = (id, patch) => saveActions(item.id, actions.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const addAction = () => {
    const next = Math.max(0, ...actions.map((a) => Number(a.id.split("-")[1]))) + 1;
    const due = new Date();
    due.setDate(due.getDate() + 5);
    saveActions(item.id, [
      ...actions,
      { id: `CA-${next}`, kind: "support", description: "", owner: item.engineer, priority: "Medium", dueDate: due.toISOString(), status: "Not Started", verification: "" },
    ]);
  };
  const close = () => {
    setMode(null);
    setReason("");
  };

  return (
    <section className="panel">
      <div className="flex flex-col gap-2 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 grid h-6 w-6 place-items-center rounded bg-[#EEF4FF] text-[#2563EB]">
            <Wrench className="h-3 w-3" />
          </span>
          <div>
            <h2 className="font-heading text-[13.5px] font-semibold tracking-[-0.01em] text-[#0B2138]">Corrective action plan</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Root cause: {item.diagnosis?.primary}</p>
          </div>
        </div>
        <StatusBadge value={item.actionsApproved ? "Approved" : "Pending"} label={item.actionsApproved ? "Plan approved" : "Waiting for approval"} />
      </div>

      <div className="divide-y divide-border">
        {actions.map((action) => (
          <div key={action.id} className="p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="num rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-[#12406F]">{action.id}</span>
                <span
                  className={
                    action.kind === "remedy"
                      ? "rounded bg-[#EEF4FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4FD8]"
                      : "rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                  }
                >
                  {KIND_LABEL[action.kind]}
                </span>
                <StatusBadge value={action.priority} dot={false} />
              </div>
              <div className="flex items-center gap-1.5">
                <ActionStatusSelect item={item} action={action} disabled={busy} />
                {editable && (
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-red-600" onClick={() => saveActions(item.id, actions.filter((a) => a.id !== action.id))} aria-label={`Remove ${action.id}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>

            {editable ? (
              <>
                <Textarea aria-label={`Description of ${action.id}`} value={action.description} onChange={(e) => update(action.id, { description: e.target.value })} rows={2} className="text-[12px] md:text-[12px]" placeholder="What has to be done" />
                <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  <Pick label="Owner" value={action.owner} options={ENGINEERS} onChange={(owner) => update(action.id, { owner })} />
                  <Pick label="Priority" value={action.priority} options={PRIORITIES} onChange={(priority) => update(action.id, { priority })} />
                  <div>
                    <Label htmlFor={`due-${action.id}`} className="mb-1 block text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
                      Due date
                    </Label>
                    <Input id={`due-${action.id}`} type="date" value={toDateInput(action.dueDate)} onChange={(e) => e.target.value && update(action.id, { dueDate: fromDateInput(e.target.value) })} className="h-8 text-[11.5px] md:text-[11.5px]" />
                  </div>
                  <div>
                    <Label htmlFor={`verify-${action.id}`} className="mb-1 block text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
                      Proof of completion
                    </Label>
                    <Input id={`verify-${action.id}`} value={action.verification} onChange={(e) => update(action.id, { verification: e.target.value })} className="h-8 text-[11.5px] md:text-[11.5px]" />
                  </div>
                </div>
              </>
            ) : (
              <>
                <p className="text-[12.5px] text-foreground">{action.description}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {action.owner} · due {formatDate(action.dueDate)}
                  {action.verification && ` · proof: ${action.verification}`}
                </p>
              </>
            )}
          </div>
        ))}
        {actions.length === 0 && <p className="p-6 text-center text-[12px] text-muted-foreground">The plan is empty. Add at least one action.</p>}
      </div>

      {editable && (
        <div className="border-t border-border px-4 py-3">
          {!hasRemedy && (
            <p className="mb-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900">
              No action in this plan removes the cause. The defect will come back during monitoring.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={!actions.length || incomplete} onClick={() => setMode("approve")}>
              <BadgeCheck className="mr-1.5 h-3.5 w-3.5" /> Approve plan
            </Button>
            <Button size="sm" variant="outline" onClick={() => setMode("reject")}>
              <ThumbsDown className="mr-1.5 h-3.5 w-3.5" /> Send back
            </Button>
            <Button variant="ghost" size="sm" onClick={addAction}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Add an action
            </Button>
            {incomplete && <span className="text-[11px] text-amber-800">Every action needs a description.</span>}
          </div>
          {item.actionsRejectedReason && <p className="mt-2 text-[11.5px] text-red-800">Sent back: {item.actionsRejectedReason}</p>}
        </div>
      )}
      {canUpdateActions(item) && (
        <p className="border-t border-border px-4 py-2.5 text-[11px] text-muted-foreground">
          Set each action to Completed as the work is done. The repair takes effect once every action that removes the cause is complete.
        </p>
      )}

      <ConfirmationModal
        open={mode === "approve"}
        onOpenChange={close}
        title="Approve the action plan?"
        description={`${actions.length} actions go to their owners. The plan cannot be edited afterwards.`}
        confirmLabel="Approve plan"
        onConfirm={() => {
          approveActions(item.id);
          close();
          toast.success("Action plan approved");
        }}
      />
      <ConfirmationModal
        open={mode === "reject"}
        onOpenChange={close}
        title="Send the plan back"
        description="The plan stays open for editing. The reason goes into the audit trail."
        confirmLabel="Send back"
        tone="destructive"
        confirmDisabled={reason.trim().length < 5}
        onConfirm={() => {
          rejectActions(item.id, reason.trim());
          close();
          toast.info("Plan sent back");
        }}
      >
        <Label htmlFor="plan-reason" className="mb-1.5 block text-[11.5px] font-medium">
          What has to change?
        </Label>
        <Textarea id="plan-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="text-[12px] md:text-[12px]" />
      </ConfirmationModal>
    </section>
  );
}
