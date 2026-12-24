import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/common/PageHeader";
import EvidenceCard from "@/components/investigation/EvidenceCard";
import { useInvestigation } from "@/lib/store";

export const Route = createFileRoute("/evidence")({
  component: EvidenceRepositoryPage,
  head: () => ({ meta: [{ title: "Evidence Repository — Manufacturing Quality AI" }] }),
});

const SOURCES = ["All", "Machine Logs", "Production Records", "Maintenance Records", "Material Reports", "Historical Cases", "Quality Procedures"];
const PAGE = 18;

function EvidenceRepositoryPage() {
  const { cases } = useInvestigation();
  const [source, setSource] = useState("All");
  const [query, setQuery] = useState("");
  const [caseId, setCaseId] = useState("All");
  const [limit, setLimit] = useState(PAGE);

  const records = useMemo(() => cases.flatMap((c) => c.evidence.map((evidence) => ({ evidence, item: c }))), [cases]);
  const term = query.trim().toLowerCase();
  const filtered = records.filter(
    ({ evidence, item }) =>
      (source === "All" || evidence.sourceType === source) &&
      (caseId === "All" || item.id === caseId) &&
      (!term || [evidence.id, evidence.name, evidence.finding, evidence.reference, item.id, item.machineId].join(" ").toLowerCase().includes(term))
  );
  const change = (setter) => (value) => {
    setter(value);
    setLimit(PAGE);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={`${records.length} records`}
        title="Evidence Repository"
        subtitle="Every record the agent has retrieved, across all cases. Open the case to exclude a record from the reasoning."
      />

      <div className="panel p-3">
        <div className="flex flex-wrap gap-1.5">
          {SOURCES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={source === item}
              onClick={() => change(setSource)(item)}
              className={`rounded-md border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                source === item ? "border-[#D7E3F4] bg-[#F4F8FF] text-[#12406F]" : "border-transparent text-muted-foreground hover:bg-secondary"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search evidence" value={query} onChange={(e) => change(setQuery)(e.target.value)} placeholder="Search by record, finding, batch or machine…" className="h-9 pl-8 text-[12.5px] md:text-[12.5px]" />
          </div>
          <Select value={caseId} onValueChange={change(setCaseId)}>
            <SelectTrigger aria-label="Case" className="h-9 w-[190px] text-[12px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All cases</SelectItem>
              {cases
                .filter((c) => c.evidence.length)
                .map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.id}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <p className="text-[11.5px] text-muted-foreground">
        {filtered.length} record{filtered.length === 1 ? "" : "s"}
      </p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.slice(0, limit).map(({ evidence, item }) => (
          <EvidenceCard
            key={`${item.id}-${evidence.id}`}
            evidence={evidence}
            excluded={item.evidenceReviews[evidence.id] === "Excluded"}
            caseLink={
              <Link to="/cases/$caseId" params={{ caseId: item.id }} search={{ step: 3 }} className="num font-medium text-[#2563EB] hover:underline">
                {item.id}
              </Link>
            }
          />
        ))}
      </div>
      {filtered.length > limit && (
        <Button variant="outline" onClick={() => setLimit((v) => v + PAGE)}>
          Show {Math.min(PAGE, filtered.length - limit)} more
        </Button>
      )}
      {filtered.length === 0 && <div className="panel p-10 text-center text-[12.5px] text-muted-foreground">No records match.</div>}
    </div>
  );
}
