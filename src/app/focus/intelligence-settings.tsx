import { useEffect, useMemo, useRef, useState } from "react";
import { usePracticeSessions, useRounds } from "../../data/hooks";
import { useIntelligence } from "../../intelligence/ai";
import { chromeAvailability, startChrome, type ChromeAvailability } from "../../intelligence/ai/providers";
import { testOnDeviceModel } from "../../intelligence/ai/service";
import { dismissKeyMigrationNotice, hasPendingKeyMigrationNotice, updateIntelligence } from "../../intelligence/ai/storage";
import { ASK_QUESTIONS, buildChatGptHandoff, type AskQuestionId } from "../../intelligence/ask-pin";
import { useFocusState } from "./use-focus-state";
import { ListRow } from "../common";
import { Button, InsetGroup } from "../ui/primitives";
import { Sheet } from "../ui/sheet";
import "./intelligence.css";

const questionOptions = Object.entries(ASK_QUESTIONS) as Array<[AskQuestionId, string]>;

export function IntelligenceSettings() {
  const { settings, paused } = useIntelligence();
  const [open, setOpen] = useState(false);
  const detail = settings?.enabled ? paused ? "Paused" : "On" : "Off";

  return <>
    <ListRow title="Intelligence" detail={detail} onClick={() => setOpen(true)} />
    {open && <Sheet title="Intelligence" className="pin-sheet intelligence-sheet" onClose={() => setOpen(false)}>
      {settings ? <DeviceIntelligenceSettings settings={settings} paused={paused} /> : <p role="status">Loading device settings…</p>}
    </Sheet>}
  </>;
}

type Settings = NonNullable<ReturnType<typeof useIntelligence>["settings"]>;

function DeviceIntelligenceSettings({ settings, paused }: { settings: Settings; paused: boolean }) {
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const [busy, setBusy] = useState(false);
  const [stagedEnabled, setStagedEnabled] = useState<boolean>();
  const enabled = stagedEnabled ?? settings.enabled;
  const [chrome, setChrome] = useState<ChromeAvailability>("unavailable");
  const controller = useRef<AbortController | null>(null);
  const showMigrationNotice = hasPendingKeyMigrationNotice(settings);

  useEffect(() => {
    let current = true;
    void chromeAvailability().then((availability) => { if (current) setChrome(availability); });
    return () => { current = false; };
  }, [feedback]);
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
    act(() => testOnDeviceModel(started, cancellation.signal), "On-device model ready.");
  }

  const statusText = paused
    ? "Paused during tournament recording."
    : chrome === "available"
      ? "Chrome on-device AI is ready."
      : chrome === "downloadable" || chrome === "downloading"
        ? "Chrome on-device AI can download on this device."
        : "Using local calculations. Chrome on-device AI is unavailable in this browser.";

  return <div className="intelligence-settings">
    {showMigrationNotice && <div className="notice" role="status">
      <p>Saved API keys were removed for security. Pin now runs locally or with Chrome on-device AI.</p>
      <div className="intelligence-actions">
        <Button tone="quiet" disabled={busy} onClick={() => act(() => dismissKeyMigrationNotice())}>Dismiss</Button>
      </div>
    </div>}
    <InsetGroup>
      <label className="pin-row intelligence-setting"><span className="pin-row__copy"><strong>Use on-device AI</strong></span>
        <input className="intelligence-switch" type="checkbox" role="switch" checked={enabled} disabled={busy}
          onChange={(event) => {
            const next = event.currentTarget.checked;
            setStagedEnabled(next);
            act(() => updateIntelligence({ enabled: next }).catch((error: unknown) => { setStagedEnabled(undefined); throw error; }));
          }} />
      </label>
    </InsetGroup>
    <p className="intelligence-secondary" role="status">{statusText}</p>
    {chrome !== "unavailable" && <div className="intelligence-actions">
      <Button tone="secondary" disabled={!enabled || paused || busy} onClick={checkModel}>Check on-device model</Button>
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
  const [status, setStatus] = useState<"" | "copied" | "opened" | "manual">("");
  const preview = useRef<HTMLTextAreaElement>(null);

  const handoff = useMemo(() => {
    if (!rounds || !sessions) return null;
    try {
      return buildChatGptHandoff(question, rounds, sessions, focus, generatedAt);
    } catch {
      return null;
    }
  }, [question, rounds, sessions, focus, generatedAt]);

  async function copyOnly() {
    if (!handoff) return;
    try {
      await navigator.clipboard.writeText(handoff.prompt);
      setStatus("copied");
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setStatus("manual");
    }
  }

  async function copyAndOpen() {
    if (!handoff) return;
    try {
      await navigator.clipboard.writeText(handoff.prompt);
      setStatus("opened");
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setStatus("manual");
    }
    window.open(handoff.url, "_blank", "noopener,noreferrer");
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
    <p className="intelligence-secondary">Nothing is sent automatically. Review the structured summary before copying or opening ChatGPT.</p>
    <label className="sr-only" htmlFor="pin-chatgpt-preview">Structured summary prompt</label>
    <textarea
      id="pin-chatgpt-preview"
      ref={preview}
      rows={4}
      readOnly
      value={handoff?.prompt ?? ""}
      spellCheck={false}
    />
    <div className="intelligence-actions">
      <Button tone="secondary" disabled={!handoff} onClick={() => void copyOnly()}>Copy prompt</Button>
      <Button disabled={!handoff} onClick={() => void copyAndOpen()}>Open in ChatGPT</Button>
    </div>
    {status && <p role="status" className="intelligence-secondary">
      {status === "copied" ? "Prompt copied." : status === "opened" ? "Prompt copied and ChatGPT opened." : "Select and copy the summary above."}
    </p>}
  </section>;
}
