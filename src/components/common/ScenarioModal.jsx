import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import StatusBadge from "@/components/common/StatusBadge";
import { SCENARIOS } from "@/sim/scenarios";
import { useInvestigation } from "@/lib/store";

export default function ScenarioModal({ open, onOpenChange }) {
  const { state, loadScenario, resetWorld } = useInvestigation();
  const navigate = useNavigate();
  const [confirmReset, setConfirmReset] = useState(false);
  const [seed, setSeed] = useState(state.seed);

  const handleLoad = (scenario) => {
    const caseId = loadScenario(scenario.id);
    onOpenChange(false);
    toast.success(`Scenario ${scenario.id} loaded`, { description: scenario.note });
    navigate({ to: "/cases/$caseId", params: { caseId }, search: {} });
  };

  const handleReset = () => {
    resetWorld(seed.trim() || undefined);
    setConfirmReset(false);
    onOpenChange(false);
    toast.success("Simulation reset", { description: "Your own cases were cleared and the history was rebuilt." });
    navigate({ to: "/" });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-heading text-[18px] tracking-[-0.01em]">
            <Sparkles className="h-4 w-4 text-[#2563EB]" />
            Load a scenario
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">
            Each one opens a fresh case with a hidden fault. Loading it again starts it from the beginning.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {SCENARIOS.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              onClick={() => handleLoad(scenario)}
              className="group flex w-full items-start gap-3 rounded-lg border border-border bg-white p-3 text-left transition-colors hover:border-[#BFD3F2] hover:bg-[#F7FAFF]"
            >
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md bg-secondary font-heading text-[12px] font-semibold text-[#12406F]">
                {scenario.id}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-heading text-[13px] font-semibold text-foreground">{scenario.title}</span>
                  <StatusBadge value={scenario.severity} dot={false} />
                </span>
                <span className="mt-1 block text-[12px] leading-relaxed text-muted-foreground">
                  {scenario.summary} {scenario.note}
                </span>
              </span>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-[#2563EB]" />
            </button>
          ))}
        </div>

        <div className="mt-3 rounded-lg border border-dashed border-border bg-secondary/40 p-3">
          <p className="text-[12.5px] font-medium text-foreground">Reset the simulation</p>
          <p className="text-[11.5px] text-muted-foreground">
            Deletes your cases and rebuilds the starting history. A different seed gives a different factory.
          </p>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div>
              <Label htmlFor="world-seed" className="mb-1 block text-[10.5px] text-muted-foreground">
                Seed
              </Label>
              <Input id="world-seed" value={seed} onChange={(event) => setSeed(event.target.value)} className="h-8 w-40 text-[12px] md:text-[12px]" />
            </div>
            {confirmReset ? (
              <>
                <Button size="sm" className="bg-red-600 text-white hover:bg-red-700" onClick={handleReset}>
                  Delete my cases and reset
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setConfirmReset(true)}>
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
