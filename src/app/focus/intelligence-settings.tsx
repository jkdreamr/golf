import { useEffect, useMemo, useRef, useState } from "react";
import { usePracticeSessions, useRounds } from "../../data/hooks";
import { useIntelligence } from "../../intelligence/ai";
import { chromeAvailability, startChrome, type ChromeAvailability } from "../../intelligence/ai/providers";
import { testOnDeviceModel } from "../../intelligence/ai/service";
import { updateIntelligence } from "../../intelligence/ai/storage";
import { ASK_QUESTIONS, buildChatGptHandoff, CHATGPT_BASE_URL, type AskContext, type AskQuestionId } from "../../intelligence/ask-pin";
import { useFocusState } from "./use-focus-state";
import { ListRow } from "../common";
import { Button, InsetGroup } from "../ui/primitives";
import { Sheet } from "../ui/sheet";
import "./intelligence.css";
import "./intelligence-settings.css";

const questionOptions = Object.entries(ASK_QUESTIONS) as Array<[AskQuestionId, string]>;

export function IntelligenceSettings() {
  const { settings, paused } = useIntelligence();
  const [open, setOpen] = useState(false);
  const [chrome, setChrome] = useState<ChromeAvailability>();
  const [modelChecked, setModelChecked] = useState(0);
  useEffect(() => {
    let current = true;
    const refresh = () => { void chromeAvailability().then((status) => { if (current) setChrome(status); }); };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      current = false;
      window.removeEventListener("focus", refresh);
    };
  }, [open, modelChecked]);

  const detail = paused ? "Paused" : chrome === "unavailable" ? "Unavailable" : settings?.enabled && chrome ? "On" : "Off";

  return <>
    <ListRow title="Intelligence" detail={detail} onClick={() => setOpen(true)} />
    {open && <Sheet title="Intelligence" className="pin-sheet intelligence-sheet" onClose={() => setOpen(false)}>
      {settings ? <DeviceIntelligenceSettings settings={settings} paused={paused} chrome={chrome}
        onModelChecked={() => setModelChecked((count) => count + 1)} /> : <p role="status">Loading…</p>}
    </Sheet>}
  </>;
}

type Settings = NonNullable<ReturnType<typeof useIntelligence>["settings"]>;

function DeviceIntelligenceSettings({ settings, paused, chrome, onModelChecked }: {
  settings: Settings;
  paused: boolean;
  chrome: ChromeAvailability | undefined;
  onModelChecked: () => void;
}) {
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const [busy, setBusy] = useState(false);
  const [stagedEnabled, setStagedEnabled] = useState<boolean>();
  const supported = chrome !== undefined && chrome !== "unavailable";
  const enabled = supported && (stagedEnabled ?? settings.enabled);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (stagedEnabled === settings.enabled) setStagedEnabled(undefined); }, [stagedEnabled, settings.enabled]);

  function act(action: () => Promise<unknown>, success?: string) {
    setFeedback(undefined);
    setBusy(true);
    void action().then(() => {
      if (success) setFeedback({ text: success, error: false });
    }, (error: unknown) => {
      setFeedback({ text: error instanceof Error ? error.message : "Pin could not update Intelligence.", error: true });
    }).finally(() => setBusy(false));
  }

  function checkModel() {
    const cancellation = new AbortController();
    controller.current = cancellation;
    const started = chrome !== "available" ? startChrome(cancellation.signal) : undefined;
    act(() => testOnDeviceModel(started, cancellation.signal).finally(onModelChecked), "Model ready");
  }

  const statusText = paused
    ? "Tournament mode · Paused"
    : chrome === "available"
      ? "Model ready"
      : chrome === "downloadable" ? "Download available"
      : chrome === "downloading" ? "Downloading model…"
      : chrome === "unavailable" ? "Unavailable · Local calculations"
      : "Checking availability…";

  return <div className="intelligence-settings">
    <InsetGroup>
      <label className="pin-row intelligence-setting">
        <span className="pin-row__copy"><strong>Use on-device AI</strong><small id="device-ai-status" role="status">{statusText}</small></span>
        <input className="intelligence-switch" type="checkbox" role="switch" aria-label="Use on-device AI"
          aria-describedby="device-ai-status" checked={enabled} disabled={!supported || paused || busy}
          onChange={(event) => {
            const next = event.currentTarget.checked;
            setStagedEnabled(next);
            act(() => updateIntelligence({ enabled: next }).catch((error: unknown) => { setStagedEnabled(undefined); throw error; }));
          }} />
      </label>
    </InsetGroup>
    {supported && enabled && !paused && <div className="intelligence-actions">
      <Button tone="secondary" disabled={busy} onClick={checkModel}>{chrome === "downloadable" ? "Download model" : "Check on-device model"}</Button>
    </div>}
    {!paused && <ChatGptHandoffSection />}
    <div aria-live="polite" className={feedback?.error ? "form-error" : "intelligence-secondary"}>{feedback?.text ?? (busy ? "Working…" : "")}</div>
  </div>;
}

function ChatGptHandoffSection() {
  const rounds = useRounds("personal");
  const sessions = usePracticeSessions("personal");
  const focus = useFocusState();
  const [question, setQuestion] = useState<AskQuestionId>("season");
  const [generatedAt] = useState(() => new Date());
  const [status, setStatus] = useState<"" | "copied" | "paste" | "error">("");

  const handoff = useMemo(() => {
    if (!rounds || !sessions) return null;
    try {
      return buildChatGptHandoff(question, rounds, sessions, focus, generatedAt);
    } catch {
      return null;
    }
  }, [question, rounds, sessions, focus, generatedAt]);

  async function copyPrompt(openChatGpt: boolean) {
    if (!handoff) return;
    try {
      const copying = navigator.clipboard.writeText(handoff.prompt);
      if (openChatGpt) window.open(CHATGPT_BASE_URL, "_blank", "noopener,noreferrer");
      await copying;
      setStatus(openChatGpt ? "paste" : "copied");
    } catch {
      setStatus("error");
    }
  }

  return <section className="intelligence-section" aria-label="ChatGPT handoff">
    <div className="field">
      <label htmlFor="pin-chatgpt-question" className="field__label">ChatGPT handoff</label>
      <select id="pin-chatgpt-question" value={question} onChange={(event) => {
        setQuestion(event.currentTarget.value as AskQuestionId);
        setStatus("");
      }}>
        {questionOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    {handoff && <HandoffSummary context={handoff.context} />}
    <div className="intelligence-actions">
      <Button tone="secondary" disabled={!handoff} onClick={() => void copyPrompt(false)}>Copy prompt</Button>
      <Button disabled={!handoff} onClick={() => void copyPrompt(true)}>Copy &amp; open ChatGPT</Button>
    </div>
    <p className="intelligence-secondary">Manual paste · Nothing sent by Pin</p>
    {status && <p role="status" className="intelligence-secondary">
      {status === "copied" ? "Prompt copied" : status === "paste" ? "Prompt copied · Paste in ChatGPT" : "Clipboard unavailable"}
    </p>}
  </section>;
}

function HandoffSummary({ context }: { context: AskContext }) {
  const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 2 });
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });
  return <details className="handoff-preview">
    <summary>Review summary</summary>
    <div className="handoff-preview__body">
      <h3>Observed results</h3>
      {context.focus && <p>Focus: {context.focus.title}{context.focus.target !== null && ` · Target: ${number.format(context.focus.target)} ${context.focus.unit}`}</p>}
      {context.results.length === 0 ? <p>No results</p> : <dl>
        {context.results.map(({ metric, value, unit, n, eligible, window }) => <div key={`${metric}:${window}`}>
          <dt>{metric}</dt>
          <dd>{value === null ? "Not recorded" : unit === "proportion" ? percent.format(value) : `${number.format(value)} ${unit}`}
            <small>{n} of {eligible} eligible · {window}</small>
          </dd>
        </div>)}
      </dl>}
      {context.definitions.length > 0 && <><h3>Definitions</h3><ul>{context.definitions.map((line) => <li key={line}>{line}</li>)}</ul></>}
      {context.limits.length > 0 && <><h3>Limits</h3><ul>{context.limits.map((line) => <li key={line}>{line}</li>)}</ul></>}
    </div>
  </details>;
}
