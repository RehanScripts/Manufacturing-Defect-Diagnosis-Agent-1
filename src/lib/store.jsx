import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import * as engine from "@/sim/engine";
import { createInitialState, DEFAULT_SEED } from "@/sim/seed";
import { loadScenario as buildScenario } from "@/sim/scenarios";
import { analyzeUpload } from "@/lib/images";
import { loadState, saveState } from "@/lib/storage";
import { TRACES } from "@/lib/traces";

const InvestigationContext = createContext(null);
const STEP_MS = 380;
const AUTO_MS = 1100;

/**
 * Connects the pure engine to React. `ref` always holds the newest state, so timers and
 * async work never act on a stale copy.
 */
export function InvestigationProvider({ children }) {
  const [state, setState] = useState(() => loadState() ?? createInitialState());
  const ref = useRef(state);
  const [agent, setAgent] = useState({}); // running or finished agent activity, per case
  const [auto, setAuto] = useState({}); // cases on auto-run
  const timers = useRef(new Map());
  const autoRuns = useRef(new Map());
  const saveFailed = useRef(false);

  const commit = useCallback((next) => {
    if (next === ref.current) return false;
    ref.current = next;
    setState(next);
    return true;
  }, []);

  useEffect(() => {
    const ok = saveState(state);
    if (!ok && !saveFailed.current) {
      toast.warning("Browser storage is full or blocked", {
        description: "The simulation keeps working, but new changes will be lost on reload. Use smaller photos or reset the simulation.",
      });
    }
    saveFailed.current = !ok;
  }, [state]);

  const stopAll = useCallback(() => {
    for (const list of timers.current.values()) list.forEach(clearTimeout);
    timers.current.clear();
    for (const id of autoRuns.current.values()) clearTimeout(id);
    autoRuns.current.clear();
  }, []);
  useEffect(() => stopAll, [stopAll]);

  /** Apply an engine function now. Returns true if it changed anything. */
  const act = useCallback((fn, ...args) => commit(fn(ref.current, ...args)), [commit]);

  /**
   * Run an engine step as visible agent work. The step is computed first, its real output
   * becomes the activity lines, and the result is committed when the lines have played.
   */
  const runAgent = useCallback(
    (caseId, kind, title, step, onDone) => {
      const before = engine.getCase(ref.current, caseId);
      const preview = step(ref.current);
      if (preview === ref.current) return;
      const lines = TRACES[kind](before, engine.getCase(preview, caseId));
      const show = (shown, done) =>
        setAgent((all) => ({
          ...all,
          [caseId]: {
            title,
            kind,
            done,
            steps: lines.map((l, i) => ({ label: l.label, state: i < shown ? l.result : i === shown && !done ? "running" : "pending" })),
          },
        }));
      timers.current.get(caseId)?.forEach(clearTimeout);
      show(0, false);
      const list = lines.map((_, i) =>
        setTimeout(() => {
          const last = i === lines.length - 1;
          show(i + 1, last);
          if (!last) return;
          commit(step(ref.current));
          onDone?.(engine.getCase(ref.current, caseId));
        }, STEP_MS * (i + 1))
      );
      timers.current.set(caseId, list);
    },
    [commit]
  );

  const analyzeCase = useCallback(async (item) => {
    if (item.image?.kind === "upload") return analyzeUpload(item.image);
    return engine.analyzeSimulatedImage(item.image);
  }, []);

  const runVision = useCallback(
    async (caseId) => {
      const item = engine.getCase(ref.current, caseId);
      if (!item?.image) return;
      try {
        const vision = await analyzeCase(item);
        runAgent(caseId, "vision", "Visual inspection", (s) => engine.recordVision(s, caseId, vision, Date.now()));
      } catch (error) {
        toast.error("Image analysis failed", { description: error.message });
      }
    },
    [analyzeCase, runAgent]
  );

  const stopAuto = useCallback((caseId) => {
    clearTimeout(autoRuns.current.get(caseId));
    autoRuns.current.delete(caseId);
    setAuto((all) => ({ ...all, [caseId]: false }));
  }, []);

  const startAuto = useCallback(
    async (caseId, onStage) => {
      if (autoRuns.current.has(caseId)) return;
      autoRuns.current.set(caseId, 0);
      setAuto((all) => ({ ...all, [caseId]: true }));
      setAgent((all) => ({ ...all, [caseId]: undefined }));
      const item = engine.getCase(ref.current, caseId);
      if (!item.vision && item.image?.kind === "upload") {
        try {
          const vision = await analyzeCase(item);
          commit(engine.recordVision(ref.current, caseId, vision, Date.now()));
        } catch (error) {
          toast.error("Image analysis failed", { description: error.message });
        }
      }
      const tick = () => {
        if (!autoRuns.current.has(caseId)) return;
        const step = engine.autoStep(ref.current, caseId, Date.now());
        if (!step) {
          stopAuto(caseId);
          const now = engine.getCase(ref.current, caseId);
          if (now?.status === "Closed") toast.success("Case closed", { description: `${caseId} ran through every step.` });
          else if (now) toast.info("Auto-run stopped", { description: now.escalation ? `${now.escalation.reason}. A senior engineer has to decide.` : "This step needs your decision." });
          return;
        }
        commit(step.state);
        onStage?.(step.stage);
        autoRuns.current.set(caseId, setTimeout(tick, AUTO_MS));
      };
      autoRuns.current.set(caseId, setTimeout(tick, 200));
    },
    [analyzeCase, commit, stopAuto]
  );

  const resetWorld = useCallback(
    (seed = DEFAULT_SEED) => {
      stopAll();
      setAgent({});
      setAuto({});
      commit(createInitialState(Date.now(), seed));
    },
    [commit, stopAll]
  );

  const create = useCallback(
    (result) => {
      commit(result.state);
      return result.caseId;
    },
    [commit]
  );

  const actions = useMemo(() => {
    const now = () => Date.now();
    const simple = (fn) => (...args) => act(fn, ...args, now());
    return {
      createCase: (form, options) => create(engine.createCase(ref.current, form, now(), options)),
      updateReport: (caseId, form, options) => act(engine.updateReport, caseId, form, now(), options),
      deleteDraft: simple(engine.deleteDraft),
      openCaseFromBatch: (batchId) => create(engine.openCaseFromBatch(ref.current, batchId, now())),
      loadScenario: (id) => {
        const { state: next, caseId } = buildScenario(ref.current, id, now());
        stopAuto(caseId);
        timers.current.get(caseId)?.forEach(clearTimeout);
        setAgent((all) => ({ ...all, [caseId]: undefined }));
        commit(next);
        return caseId;
      },
      runVision,
      applyDetectedCategory: simple(engine.applyDetectedCategory),
      retrieveEvidence: (caseId, onDone) =>
        runAgent(caseId, "evidence", "Evidence retrieval", (s) => engine.retrieveEvidence(s, caseId, now()), onDone),
      setEvidenceExcluded: simple(engine.setEvidenceExcluded),
      generateHypotheses: (caseId, onDone) =>
        runAgent(caseId, "hypotheses", "Hypothesis scoring", (s) => engine.generateHypotheses(s, caseId, now()), onDone),
      recommendCheck: (caseId, onDone) =>
        runAgent(caseId, "check", "Check selection", (s) => engine.recommendCheck(s, caseId, now()), onDone),
      approveCheck: (caseId, checkId) => act(engine.approveCheck, caseId, checkId, now()),
      rejectCheck: simple(engine.rejectCheck),
      runCheck: (caseId, checkId, onDone) =>
        runAgent(caseId, "result", "Diagnostic check", (s) => engine.runCheck(s, caseId, checkId, now()), onDone),
      enterCheckResult: (caseId, checkId, result, onDone) =>
        runAgent(caseId, "result", "Diagnostic check", (s) => engine.enterCheckResult(s, caseId, checkId, result, now()), onDone),
      approveDiagnosis: simple(engine.approveDiagnosis),
      rejectDiagnosis: simple(engine.rejectDiagnosis),
      escalate: simple(engine.escalateByEngineer),
      returnToInvestigation: simple(engine.returnToInvestigation),
      assignRootCause: simple(engine.assignRootCause),
      saveActions: simple(engine.saveActions),
      approveActions: simple(engine.approveActions),
      rejectActions: simple(engine.rejectActions),
      setActionStatus: simple(engine.setActionStatus),
      runMonitoringBatch: simple(engine.runMonitoringBatch),
      reopenCase: simple(engine.reopenCase),
      closeCase: simple(engine.closeCase),
      runShift: simple(engine.runShift),
      injectFault: (plantId, cause) => commit(engine.setFault(ref.current, plantId, cause)),
      markNotificationsRead: (ids) => commit({ ...ref.current, readNotifications: ids }),
      startAuto,
      stopAuto,
      resetWorld,
    };
  }, [act, commit, create, resetWorld, runAgent, runVision, startAuto, stopAuto]);

  const value = useMemo(
    () => ({ state, cases: state.cases, audit: state.audit, agent, auto, ...actions }),
    [state, agent, auto, actions]
  );
  return <InvestigationContext.Provider value={value}>{children}</InvestigationContext.Provider>;
}

export function useInvestigation() {
  const context = useContext(InvestigationContext);
  if (!context) throw new Error("useInvestigation must be used inside InvestigationProvider");
  return context;
}

/** Per-case helpers shared by the step components. */
export function useCaseActivity(caseId) {
  const { agent, auto } = useInvestigation();
  const run = agent[caseId];
  return { busy: Boolean(run && !run.done) || Boolean(auto[caseId]), auto: Boolean(auto[caseId]) };
}
