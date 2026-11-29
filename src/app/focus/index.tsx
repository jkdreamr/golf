import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { PracticeSession, Round } from "../../domain/types";
import {
  approveScorecardRequest, declineScorecardRequest, reactivateScorecardRequest, readScorecardRequests, retireScorecardRequest,
  saveScorecardRequest, shouldRetire, suggestScorecardField, type TemplateChangeRequest
} from "../../intelligence/adaptive";
import { isTournamentRecording } from "../../intelligence/ask-pin";
import { completeFocus, customizeFocus, dismissFocus, dismissSuggestion, endOwnFocus, restoreSuggestions, selectFocus, setOwnFocus, setPracticeContext } from "../../intelligence/focus-store";
import { DEFAULT_PRACTICE_CONTEXT, FACILITY_LABEL, focusNextStep, recommendFocus, type GoalEvaluation, type GoalId, type GoalSuggestion } from "../../intelligence/goals";
import { startFocusPractice } from "../../intelligence/practice-bridge";
import { routeHref } from "../shell/router";
import { Button, InsetGroup, Skeleton } from "../ui/primitives";
import { Sheet } from "../ui/sheet";
import { IntelligenceReading } from "./intelligence-reading";
import { QuickNote } from "./quick-note";
import { AskSheet } from "./ask-sheet";
import { AskEntry, EvidenceList, evidencePoints, FocusTrend, GoalList, GoalReading, reading, readingUnit, Scenario, SourceInspector } from "./readings";
import { OwnFocusForm, PracticeContextForm, Recommendation } from "./recommendation";
import { useFocusState } from "./use-focus-state";
import "./focus.css";

type Panel = { kind: "start"; id: GoalId } | { kind: "more" | "choose" | "target" | "complete" | "dismiss" | "ask" | "note" | "rationale" | "recap" | "own" | "practice" | "end-own" };

function TargetForm({ goal, target, start, busy, onSubmit }: {
  goal: GoalEvaluation; target: number | null; start: boolean; busy: boolean; onSubmit: (target: number | null) => void;
}) {
  const percent = goal.recent.unit === "proportion";
  const [text, setText] = useState(target === null ? "" : String(percent ? Number((target * 100).toFixed(10)) : target));
  const unit = percent ? "%" : readingUnit(goal.recent.unit);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(text === "" ? null : Number(text) / (percent ? 100 : 1));
  }
  return <form className="focus-target-form" onSubmit={submit}>
    {start && <div className="focus-sheet-reading">
      <span className="focus-reading-label">Baseline</span>
      <strong>{goal.baseline.value === null ? "No baseline yet" : reading(goal.baseline.value, goal.baseline.unit)}</strong>
    </div>}
    <label className="focus-target-label"><span>Target <small className="focus-secondary">(optional)</small></span>
      <span className="focus-target-input">
        <input aria-label="Target" type="number" min={0} max={percent ? 100 : goal.id === "three-putts" ? 18 : undefined}
          step="any" inputMode="decimal" value={text} onChange={(event) => setText(event.target.value)} />
        <span className="focus-secondary">{unit}</span>
      </span>
    </label>
    <Button type="submit" disabled={busy}>{start ? "Start focus" : "Save target"}</Button>
  </form>;
}

function ScorecardControls({ proposal, requests, rounds, busy, onDecide, onToggle }: {
  proposal: TemplateChangeRequest | null; requests: TemplateChangeRequest[]; rounds: readonly Round[]; busy: boolean;
  onDecide: (request: TemplateChangeRequest, approve: boolean) => void; onToggle: (request: TemplateChangeRequest) => void;
}) {
  const measurements = requests.filter(({ status }) => status === "approved" || status === "retired");
  const canReactivate = !requests.some(({ status }) => status === "approved" || status === "proposed");
  if (!proposal && !measurements.length) return null;
  return <section className="focus-section focus-scorecard">
    <div className="focus-section-head"><h2>Scorecard</h2></div>
    <InsetGroup label="Temporary scorecard tracking">
      {proposal && <div className="focus-scorecard-row">
        <div>
          <strong>Track {proposal.field.label.toLowerCase()}</strong>
          <p className="focus-secondary">{proposal.reason}</p>
          <p className="focus-secondary">Review after {proposal.retireAfterRounds} rounds. Retire anytime.</p>
        </div>
        <div className="focus-actions">
          <Button tone="secondary" disabled={busy} onClick={() => onDecide(proposal, true)}>Add to scorecard</Button>
          <Button tone="quiet" disabled={busy} onClick={() => onDecide(proposal, false)}>Not now</Button>
        </div>
      </div>}
      {measurements.map((request) => <div className="focus-scorecard-row focus-scorecard-row--approved" key={request.id}>
        <div><strong>{request.field.label}</strong>
          <p className="focus-secondary">{request.status === "retired" ? "Retired · past entries kept"
            : shouldRetire(request, rounds) ? "Active · ready to retire" : "Active on the scorecard"}</p>
        </div>
        <Button tone="quiet" disabled={busy || (request.status === "retired" && !canReactivate)} onClick={() => onToggle(request)}>
          {request.status === "retired" ? "Reactivate" : "Retire"}
        </Button>
      </div>)}
    </InsetGroup>
  </section>;
}

export function FocusPage({ rounds, sessions }: { rounds?: readonly Round[]; sessions?: readonly PracticeSession[] }) {
  const state = useFocusState();
  const requests = useLiveQuery(readScorecardRequests, []);
  const now = useMemo(() => new Date(), [rounds, sessions]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const [animate, setAnimate] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const dismissedForFocus = useRef<GoalId | null>(null);
  const active = state?.active;
  const tournament = isTournamentRecording(rounds ?? []);
  const practiceContext = state?.practice ?? DEFAULT_PRACTICE_CONTEXT;
  const plan = useMemo(() => !tournament && rounds && sessions && state ? recommendFocus(rounds, sessions, now, {
    practice: practiceContext, dismissed: state.dismissedSuggestions, targets: active ? { [active.goalId]: active.target } : undefined
  }) : null, [rounds, sessions, tournament, now, state, practiceContext, active]);
  const catalogue = useMemo(() => plan && {
    suggested: plan.recommendations.map((r): GoalSuggestion => ({ goal: r.goal, priority: r.priority, reason: r.why, n: r.goal.baseline.n + r.goal.recent.n, evidence: [...r.goal.baseline.evidence, ...r.goal.recent.evidence] })),
    selectable: plan.selectable
  }, [plan]);
  const activeGoal = catalogue && active && (catalogue.suggested.find(({ goal }) => goal.id === active.goalId)?.goal
    ?? catalogue.selectable.find(({ id }) => id === active.goalId));
  const activeStep = activeGoal && focusNextStep(activeGoal.id, practiceContext);
  const activeRecommendation = active?.target != null ? plan?.recommendations.find(({ goal }) => goal.id === active.goalId) : null;
  const points = useMemo(() => activeGoal ? evidencePoints(activeGoal) : [], [activeGoal]);
  const selected = points.find((point) => point.id === selectedId) ?? points.at(-1);
  const canPractice = Boolean(activeGoal?.practiceRequest.drillKinds.length);
  const ask = () => { setError(""); setPanel({ kind: "ask" }); };
  const more = () => { setError(""); setPanel({ kind: "more" }); };
  const quickNote = () => { setNoteSaved(false); setPanel({ kind: "note" }); };
  const recap = () => setPanel({ kind: "recap" });
  const close = () => { setError(""); setPanel(null); };

  async function run(action: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setError("");
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Pin could not save this change."); }
    finally { setPending(false); }
  }

  function practice() {
    if (!activeGoal || !canPractice) return;
    void run(async () => {
      const id = await startFocusPractice({ ...activeGoal.practiceRequest, focusTitle: activeGoal.title });
      location.hash = routeHref("practice", { session: id });
    });
  }

  useLayoutEffect(() => {
    const dismissed = dismissedForFocus.current;
    if (dismissed && state?.dismissedSuggestions.includes(dismissed)) {
      dismissedForFocus.current = null;
      picker.current?.querySelector<HTMLElement>(".focus-recommendation h2, .focus-goal-row")?.focus({ preventScroll: true });
    }
  }, [state]);

  useEffect(() => {
    if (tournament) setPanel(null);
  }, [tournament]);

  useEffect(() => {
    if (!activeGoal || tournament || panel) return;
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.repeat
        || document.querySelector("dialog[open]") || !matchMedia("(min-width: 1200px)").matches
        || (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]"))) return;
      switch (event.key.toLowerCase()) {
        case "s": if (canPractice) { event.preventDefault(); practice(); } break;
        case "a": event.preventDefault(); ask(); break;
        case "m": event.preventDefault(); more(); break;
        case "arrowleft":
        case "arrowright": {
          if (!points.length) break;
          event.preventDefault();
          const index = points.findIndex((point) => point.id === selected?.id);
          const step = event.key === "ArrowLeft" ? -1 : 1;
          setSelectedId(points[Math.max(0, Math.min(points.length - 1, index + step))].id);
          break;
        }
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });

  if (tournament) {
    const round = rounds?.find((record) => isTournamentRecording([record]));
    return <div className="page-content focus-page focus-paused">
      <p>Focus paused during tournament play.</p>
      {round && <a className="focus-link" href={routeHref("record", { round: round.id })}>Back to round</a>}
    </div>;
  }
  if (!rounds || !sessions || !state || !requests || !catalogue) {
    return <div className="page-content focus-page"><div className="page-heading"><h1>Focus</h1></div><Skeleton label="Loading focus" /></div>;
  }

  const suggested = catalogue.suggested.filter(({ goal }) => !state.dismissedSuggestions.includes(goal.id) && goal.id !== active?.goalId);
  const selectable = [...catalogue.selectable, ...catalogue.suggested.filter(({ goal }) => state.dismissedSuggestions.includes(goal.id)).map(({ goal }) => goal)]
    .filter((goal) => goal.id !== active?.goalId);
  const recommendation = plan?.recommendations.find(({ goal }) => !state.dismissedSuggestions.includes(goal.id) && goal.id !== active?.goalId);
  const choose = (goal: GoalEvaluation) => { setError(""); setPanel({ kind: "start", id: goal.id }); };
  const startGoal = panel?.kind === "start" ? (catalogue.suggested.find(({ goal }) => goal.id === panel.id)?.goal
    ?? catalogue.selectable.find(({ id }) => id === panel.id)) : null;
  const proposal = activeGoal ? requests.find((request) => request.status === "proposed" && request.goalId === activeGoal.id)
    ?? suggestScorecardField(activeGoal, rounds, requests, now) : null;

  function decide(request: TemplateChangeRequest, approve: boolean) {
    void run(async () => {
      if (!requests?.some(({ id }) => id === request.id)) await saveScorecardRequest(request);
      const result = await (approve ? approveScorecardRequest(request.id) : declineScorecardRequest(request.id));
      if (!result) throw new Error("This scorecard suggestion has already changed.");
    });
  }

  const scorecard = <ScorecardControls proposal={proposal} requests={requests} rounds={rounds}
    busy={pending} onDecide={decide} onToggle={(request) => void run(async () => {
      const result = await (request.status === "retired" ? reactivateScorecardRequest(request.id) : retireScorecardRequest(request.id));
      if (!result) throw new Error("This scorecard measurement has already changed.");
    })} />;

  const sheetTitle = panel?.kind === "start" ? startGoal?.title : panel?.kind === "choose" ? (active || state.own ? "Change goal" : "Choose a focus")
    : panel?.kind === "target" ? "Customize target" : panel?.kind === "own" ? "Your own focus" : panel?.kind === "practice" ? "Practice time" : "Focus actions";
  const own = !active ? state.own : null;
  const savedNote = noteSaved && <div className="focus-note-saved" role="status">
    Quick note saved. <a href={routeHref("journal")}>View Journal</a>
  </div>;

  return <div className={`page-content focus-page${activeGoal && active ? " focus-page--active" : ""}${canPractice ? " focus-page--practice" : ""}`}>
    {activeGoal && active ? <>
      <div className="focus-main">
        <header className="page-heading focus-heading">
          <div className="focus-heading-line">
            <p className="focus-reading-label">Focus</p>
            <div className="focus-top-tools">
              <Button tone="quiet" onClick={quickNote}>Quick note</Button>
              <Button tone="quiet" className="focus-more" title="More (M)" aria-keyshortcuts="M" onClick={more}>More</Button>
            </div>
          </div>
          <h1>{activeGoal.title}</h1>
        </header>
        {savedNote}
        {!panel && error && <p role="alert" className="focus-error">{error}</p>}
        <GoalReading goal={activeGoal} animate={animate} onAnimationEnd={() => setAnimate(false)} />
        {activeRecommendation && <p className="focus-why">{activeRecommendation.why}</p>}
        <FocusTrend key={`trend-${activeGoal.id}`} points={points} goal={activeGoal} target={active.target} selected={selected} onSelect={setSelectedId} />
        <section className="focus-section focus-next">
          <div className="focus-section-head"><h2>Next</h2></div>
          <div className="focus-next-row">
            <div><strong>{activeGoal.nextAction.title}</strong><p className="focus-secondary">{activeGoal.nextAction.detail}</p>
              {activeStep && !activeStep.available && <p className="focus-secondary">Needs: {FACILITY_LABEL[activeStep.facility].toLowerCase()}</p>}
            </div>
            {canPractice && <div className="focus-practice-action"><Button title="Start practice (S)" aria-keyshortcuts="S" onClick={practice} disabled={pending}>Start practice</Button></div>}
          </div>
          <div className="focus-top-tools">
            <Button tone="quiet" onClick={() => setPanel({ kind: "practice" })}>Edit practice</Button>
            <Button tone="quiet" onClick={() => setPanel({ kind: "rationale" })}>Why this focus</Button>
            <Button tone="quiet" onClick={recap}>Recap</Button>
          </div>
        </section>
        {scorecard}
        <Scenario goal={activeGoal} active={active} />
        <EvidenceList key={`evidence-${activeGoal.id}`} points={points} selected={selected} />
        <div className="focus-inline-ask"><AskEntry onAsk={ask} /></div>
      </div>
      <SourceInspector point={selected} onAsk={ask} />
    </> : <div className="focus-picker" ref={picker}>
      <header className="page-heading focus-picker-heading"><h1>Focus</h1>
        <div className="focus-top-tools">
          <Button tone="quiet" onClick={quickNote}>Quick note</Button>
          <Button tone="quiet" onClick={recap}>Recap</Button>
        </div>
      </header>
      {savedNote}
      {!panel && error && <p role="alert" className="focus-error">{error}</p>}
      {own ? <section className="focus-own" aria-labelledby="focus-own-title">
        <h2 id="focus-own-title">{own.title}</h2>
        {own.note && <p className="focus-why">{own.note}</p>}
        <div className="focus-recommendation-actions">
          <Button tone="quiet" onClick={() => setPanel({ kind: "choose" })}>Change</Button>
          <Button tone="quiet" onClick={() => setPanel({ kind: "end-own" })}>End focus</Button>
        </div>
      </section> : recommendation ? <Recommendation recommendation={recommendation} busy={pending}
        onStart={() => choose(recommendation.goal)}
        onDismiss={() => void run(async () => {
          dismissedForFocus.current = recommendation.goal.id;
          try { await dismissSuggestion(recommendation.goal.id); }
          catch (cause) { dismissedForFocus.current = null; throw cause; }
        })}
        onChoose={() => setPanel({ kind: "choose" })}
        onPractice={() => setPanel({ kind: "practice" })} />
      : <>
        <GoalList suggested={suggested} selectable={selectable} onSelect={choose} />
        <button type="button" className="text-button focus-own-link" onClick={() => setPanel({ kind: "own" })}>Write your own focus</button>
        {state.dismissedSuggestions.length > 0 && suggested.length === 0 && plan!.recommendations.length > 0 && <button type="button" className="text-button focus-own-link" onClick={() => void run(async () => { await restoreSuggestions(); })}>Restore suggestions</button>}
      </>}
      {scorecard}
    </div>}
    {panel?.kind === "note" && <QuickNote rounds={rounds} onClose={close} onSaved={() => { close(); setNoteSaved(true); }} />}
    {panel?.kind === "recap" && <IntelligenceReading kind="recap" onClose={close} />}
    {panel?.kind === "rationale" && activeGoal && <IntelligenceReading kind="rationale" focus={activeGoal} onClose={close} />}
    {panel?.kind === "ask" && active && <AskSheet rounds={rounds} sessions={sessions} focus={state} onClose={close} />}
    {panel && !["ask", "note", "recap", "rationale"].includes(panel.kind) && <Sheet title={sheetTitle ?? "Start focus"}
      className={`focus-sheet${["own", "practice", "choose"].includes(panel.kind) ? " focus-sheet--upper" : ""}`} onClose={close}>
      {panel.kind === "start" && startGoal && <TargetForm key={startGoal.id} goal={startGoal} target={null} start busy={pending}
        onSubmit={(target) => void run(async () => {
          await selectFocus(startGoal.id, target);
          setSelectedId(undefined);
          setAnimate(true);
          setPanel(null);
        })} />}
      {panel.kind === "more" && <div className="focus-menu">
        <button type="button" className="focus-row" onClick={() => setPanel({ kind: "choose" })}>Change goal</button>
        <button type="button" className="focus-row" onClick={() => setPanel({ kind: "target" })}>Customize target</button>
        <button type="button" className="focus-row" onClick={() => setPanel({ kind: "complete" })}>Mark complete</button>
        <button type="button" className="focus-row" onClick={() => setPanel({ kind: "dismiss" })}>Dismiss focus</button>
      </div>}
      {panel.kind === "choose" && <>
        <GoalList suggested={suggested} selectable={selectable} onSelect={choose} />
        <button type="button" className="text-button focus-own-link" onClick={() => setPanel({ kind: "own" })}>Write your own focus</button>
      </>}
      {panel.kind === "own" && <OwnFocusForm busy={pending} onSubmit={(title, note) => void run(async () => { await setOwnFocus(title, note); setPanel(null); })} />}
      {panel.kind === "practice" && <PracticeContextForm value={practiceContext} busy={pending} onSubmit={(value) => void run(async () => { await setPracticeContext(value); setPanel(null); })} />}
      {panel.kind === "end-own" && <>
        <p className="focus-confirm">End this focus?</p>
        <div className="focus-actions">
          <Button tone="quiet" onClick={close}>Cancel</Button>
          <Button disabled={pending} onClick={() => void run(async () => { await endOwnFocus(); setPanel(null); })}>End focus</Button>
        </div>
      </>}
      {panel.kind === "target" && activeGoal && active && <TargetForm goal={activeGoal} target={active.target} start={false} busy={pending}
        onSubmit={(target) => void run(async () => { await customizeFocus({ target }); setPanel(null); })} />}
      {(panel.kind === "complete" || panel.kind === "dismiss") && <>
        <p className="focus-confirm">{panel.kind === "complete" ? "Mark this focus complete?" : "Dismiss this focus?"}</p>
        <div className="focus-actions">
          <Button tone="quiet" onClick={more}>Cancel</Button>
          <Button disabled={pending} onClick={() => void run(async () => {
            await (panel.kind === "complete" ? completeFocus() : dismissFocus());
            setPanel(null);
          })}>{panel.kind === "complete" ? "Mark complete" : "Dismiss focus"}</Button>
        </div>
      </>}
      {error && <p role="alert" className="focus-error">{error}</p>}
    </Sheet>}
  </div>;
}
