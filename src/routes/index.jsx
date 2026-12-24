import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, BadgeCheck, ClipboardCheck, FolderSearch, Plus, ScanLine, Sparkles, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import ScenarioModal from "@/components/common/ScenarioModal";
import ChartCard from "@/components/charts/ChartCard";
import TrendAreaChart from "@/components/charts/TrendAreaChart";
import CategoryDonut from "@/components/charts/CategoryDonut";
import BatchRateChart from "@/components/charts/BatchRateChart";
import HorizontalBars from "@/components/charts/HorizontalBars";
import ActiveInvestigationsTable from "@/components/overview/ActiveInvestigationsTable";
import RecentActivity from "@/components/overview/RecentActivity";
import { CAUSES, CAUSE_COLORS, DEFECT_CATEGORIES, FACILITY } from "@/sim/spec";
import { summarize } from "@/sim/engine";
import { formatNumber, formatPercent, toDateInput } from "@/lib/format";
import { useInvestigation } from "@/lib/store";

export const Route = createFileRoute("/")({
  component: OverviewPage,
  head: () => ({ meta: [{ title: "Overview — Manufacturing Quality AI" }] }),
});

function dailyDefects(batches) {
  const days = new Map();
  for (const batch of [...batches].reverse()) {
    const key = toDateInput(batch.at);
    if (!days.has(key)) {
      const label = new Date(batch.at).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
      days.set(key, { label, ...Object.fromEntries(DEFECT_CATEGORIES.map((c) => [c, 0])) });
    }
    const row = days.get(key);
    for (const c of DEFECT_CATEGORIES) row[c] += batch.defects[c];
  }
  return [...days.values()];
}

const STATUS_GROUPS = [
  { name: "Investigating", color: "#F59E0B", has: ["Under Investigation"] },
  { name: "Escalated", color: "#DC2626", has: ["Escalated"] },
  { name: "Corrective action", color: "#6366F1", has: ["Diagnosis Approved", "Corrective Action Approved", "Corrective Action In Progress"] },
  { name: "Verified or closed", color: "#059669", has: ["Verified", "Closed"] },
];

function OverviewPage() {
  const { state } = useInvestigation();
  const [scenarioOpen, setScenarioOpen] = useState(false);
  const s = useMemo(() => summarize(state), [state]);
  const trend = useMemo(() => dailyDefects(s.batches), [s.batches]);
  const waiting = s.approvals.diagnoses + s.approvals.plans + s.approvals.escalations;
  const causes = CAUSES.map((name) => ({ name, color: CAUSE_COLORS[name], value: s.closed.filter((c) => c.diagnosis.primary === name).length }))
    .filter((c) => c.value)
    .sort((a, b) => b.value - a.value);
  const statuses = STATUS_GROUPS.map((g) => ({ ...g, value: state.cases.filter((c) => g.has.includes(c.status)).length })).filter((g) => g.value);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={FACILITY}
        title="Manufacturing Quality Overview"
        subtitle="Four simulated CNC machines, the defects they produce, and the investigations into why."
        actions={
          <>
            <Button variant="outline" onClick={() => setScenarioOpen(true)}>
              <Sparkles className="mr-1.5 h-4 w-4" /> Load Scenario
            </Button>
            <Button asChild>
              <Link to="/new">
                <Plus className="mr-1.5 h-4 w-4" /> New Investigation
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Units inspected" value={formatNumber(s.inspected)} hint={`${s.batches.length} batches on record`} icon={ScanLine} />
        <StatCard label="Defective units" value={formatNumber(s.defective)} hint={`${formatPercent(s.inspected ? s.defective / s.inspected : 0)} of inspected units`} icon={AlertTriangle} tone="danger" />
        <StatCard label="Open investigations" value={s.open.length} hint={`${s.closed.length} closed`} icon={FolderSearch} tone="warning" />
        <StatCard label="Waiting for a person" value={waiting} hint={`Diagnoses ${s.approvals.diagnoses} · Plans ${s.approvals.plans} · Escalations ${s.approvals.escalations}`} icon={ClipboardCheck} />
        <StatCard label="Closed with an effective fix" value={s.closed.filter((c) => c.effectiveness?.result === "Effective").length} hint="Confirmed by three monitoring batches" icon={BadgeCheck} tone="success" />
        <StatCard label="Correct root cause" value={s.closed.length ? `${s.correct} of ${s.closed.length}` : "—"} hint="Closed cases compared with the hidden fault" icon={Target} />
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Defects per day" subtitle="Production line only">
          <TrendAreaChart data={trend} />
        </ChartCard>
        <ChartCard title="Defects by type" subtitle="A unit can have more than one">
          <CategoryDonut data={s.byCategory} centerLabel="Defects" />
        </ChartCard>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <ChartCard title="Latest batches" subtitle="All four machines">
          <BatchRateChart batches={s.batches.slice(0, 24).reverse()} />
        </ChartCard>
        <ChartCard title="Root causes found" subtitle="Closed cases">
          <HorizontalBars data={causes} empty="No closed cases yet." />
        </ChartCard>
        <ChartCard title="Cases by status">
          <CategoryDonut data={statuses} centerLabel="Cases" />
        </ChartCard>
      </div>

      <ActiveInvestigationsTable cases={state.cases} />
      <RecentActivity />
      <ScenarioModal open={scenarioOpen} onOpenChange={setScenarioOpen} />
    </div>
  );
}
