import { useEffect, useRef, useState } from "react";
import { type AiResult, useIntelligence } from "../../intelligence/ai";
import { dateKey } from "../../intelligence/ai/search";
import { compileFocusPractice } from "../../intelligence/practice-bridge";
import type { GoalEvaluation } from "../../intelligence/goals";
import { Button, Segmented } from "../ui/primitives";
import { Sheet } from "../ui/sheet";

export function IntelligenceReading({ kind, focus, onClose }: {
  kind: "rationale" | "recap"; focus?: GoalEvaluation; onClose: () => void;
}) {
  const { ai, paused } = useIntelligence();
  const [result, setResult] = useState<AiResult<string>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [period, setPeriod] = useState<"week" | "season">("week");
  const [reading, setReading] = useState<"focus" | "practice">("focus");
  const request = useRef(0);
  const label = kind === "recap" ? "Recap" : reading === "practice" ? "Practice rationale" : "Focus rationale";
  const canShare = typeof navigator.share === "function";

  async function generate(action: () => Promise<AiResult<string>>) {
    const ticket = ++request.current;
    setBusy(true); setError(""); setFeedback("");
    try {
      const response = await action();
      if (request.current === ticket) setResult(response);
    } catch {
      if (request.current === ticket) setError("Pin could not prepare this reading.");
    } finally {
      if (request.current === ticket) setBusy(false);
    }
  }

  useEffect(() => {
    if (kind === "rationale" && focus) void generate(() => ai.focusRationale(focus));
    return () => { request.current++; };
  }, [ai, kind, focus]);

  function recap() {
    const now = new Date();
    const from = new Date(now);
    if (period === "week") from.setDate(now.getDate() - 6);
    else from.setMonth(0, 1);
    void generate(() => ai.recap({ from: dateKey(from), through: dateKey(now), period }));
  }

  async function share() {
    if (!result?.value) return;
    setError(""); setFeedback("");
    try {
      const title = period === "week" ? "My weekly golf recap" : "My season golf recap";
      if (canShare) await navigator.share({ title, text: result.value });
      else {
        await navigator.clipboard.writeText(`${title}\n\n${result.value}`);
        setFeedback("Recap copied.");
      }
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) setError("Pin could not share this recap. You can select and copy the text.");
    }
  }

  return <Sheet title={label} className="pin-sheet intelligence-sheet" onClose={onClose}>
    <div className="intelligence-reading">
      {kind === "recap" && <Segmented label="Recap range" value={period} options={[{ id: "week", label: "Last 7 days" }, { id: "season", label: "Year to date" }]}
        onChange={(choice) => { request.current++; setBusy(false); setPeriod(choice); setResult(undefined); setError(""); setFeedback(""); }} />}
      {busy ? <p role="status">Preparing…</p> : result && !paused && (
        result.value ? <p className="intelligence-recap-text">{result.value}</p> : <p>No completed activity in this range.</p>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {feedback && <p role="status">{feedback}</p>}
      <div className="intelligence-actions">
        {kind === "recap" && !result && <Button disabled={busy || paused} onClick={recap}>Prepare recap</Button>}
        {kind === "recap" && result?.value && !paused && <Button onClick={() => void share()}>{canShare ? "Share recap" : "Copy recap"}</Button>}
        {kind === "rationale" && reading === "focus" && focus?.practiceRequest.drillKinds.length && !busy
          ? <Button tone="secondary" disabled={paused} onClick={() => {
            setReading("practice"); setResult(undefined);
            void generate(async () => ai.practiceRationale(await compileFocusPractice({ ...focus.practiceRequest, focusTitle: focus.title })));
          }}>Why this practice</Button> : null}
      </div>
    </div>
  </Sheet>;
}
