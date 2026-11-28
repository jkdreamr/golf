import { useEffect, useRef, useState, type FormEvent } from "react";
import { useIntelligence } from "../../intelligence/ai";
import { chromeAvailability, PROVIDERS, providerIds, startChrome, type ProviderId } from "../../intelligence/ai/providers";
import { testConnection } from "../../intelligence/ai/service";
import { removeProviderKey, saveProviderKey, today, updateIntelligence } from "../../intelligence/ai/storage";
import { ListRow } from "../common";
import { Button, InsetGroup } from "../ui/primitives";
import { Sheet } from "../ui/sheet";
import "./intelligence.css";

export function IntelligenceSettings() {
  const { settings, paused } = useIntelligence();
  const [open, setOpen] = useState(false);
  return <>
    <ListRow title="Intelligence" detail={settings?.enabled ? paused ? "Paused" : "On" : "Off"} onClick={() => setOpen(true)} />
    {open && <Sheet title="Intelligence" className="pin-sheet intelligence-sheet" onClose={() => setOpen(false)}>
      {settings ? <ProviderSettings settings={settings} paused={paused} /> : <p role="status">Loading device settings…</p>}
    </Sheet>}
  </>;
}

type Settings = NonNullable<ReturnType<typeof useIntelligence>["settings"]>;

function ProviderSettings({ settings, paused }: { settings: Settings; paused: boolean }) {
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState("");
  const [stagedEnabled, setStagedEnabled] = useState<boolean>();
  const enabled = stagedEnabled ?? settings.enabled;
  const [chrome, setChrome] = useState("unavailable");
  const controller = useRef<AbortController | null>(null);
  const id = settings.preferred;
  const provider = PROVIDERS[id];
  const connected = id !== "chrome" && settings.configured.includes(id);
  const usage = settings.usage.find((record) => record.id === id);
  const usedToday = usage?.day === today() ? usage.requests : 0;
  const limited = (usage?.limitedUntil ?? 0) > Date.now();
  const remaining = usage?.quota.remaining;
  const ready = id === "chrome" ? chrome !== "unavailable" : connected;

  useEffect(() => {
    if (id !== "chrome") return;
    let current = true;
    void chromeAvailability().then((availability) => { if (current) setChrome(availability); });
    return () => { current = false; };
  }, [id, feedback]);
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

  function save(event: FormEvent) {
    event.preventDefault();
    if (id === "chrome") return;
    act(async () => { await saveProviderKey(id, key); setKey(""); }, "Key saved on this device.");
  }

  function test() {
    const cancellation = new AbortController();
    controller.current = cancellation;
    const started = id === "chrome" && chrome !== "available" ? startChrome(cancellation.signal) : undefined;
    act(() => testConnection(id, started, cancellation.signal), "Connection verified.");
  }

  return <div className="intelligence-settings">
    <InsetGroup>
      <label className="pin-row intelligence-setting"><span className="pin-row__copy"><strong>Use AI</strong></span>
        <input className="intelligence-switch" type="checkbox" role="switch" checked={enabled} disabled={busy}
          onChange={(event) => {
            const enabled = event.currentTarget.checked;
            setStagedEnabled(enabled);
            act(() => updateIntelligence({ enabled }).catch((error: unknown) => { setStagedEnabled(undefined); throw error; }));
          }} />
      </label>
    </InsetGroup>
    <p className="intelligence-secondary">Keys stay in this browser, and configured cloud providers receive verified golf facts or text you explicitly allow.</p>
    {paused && <p role="status" className="intelligence-secondary">AI pauses during tournament recording.</p>}
    <section className="intelligence-section" aria-label="Provider setup">
      <div className="field"><label htmlFor="pin-ai-provider" className="field__label">Provider</label>
        <select id="pin-ai-provider" value={id} disabled={busy} onChange={(event) => {
          const preferred = event.currentTarget.value as ProviderId;
          setKey(""); act(() => updateIntelligence({ preferred }));
        }}>
          {providerIds.map((option) => <option key={option} value={option}>{PROVIDERS[option].label}</option>)}
        </select>
      </div>
      <div className="intelligence-usage" aria-label="Provider usage">
        <span>{provider.rate}</span>
        <span>{usedToday} {usedToday === 1 ? "request" : "requests"} today</span>
      </div>
      {limited && <p className="intelligence-secondary" role="status">Provider quota reached. Pin can use your other configured providers.</p>}
      {remaining !== undefined && remaining !== null && (!usage?.quota.resetAt || usage.quota.resetAt > Date.now()) &&
        <p className="intelligence-secondary">{remaining} requests remaining{usage?.quota.window === "day" ? " today" : usage?.quota.window === "minute" ? " this minute" : " in the provider’s window"}.</p>}
      {id === "openai" && <p className="intelligence-secondary">OpenAI advises against browser API keys. Use a dedicated, restricted project key only if you accept the exposure and usage costs.</p>}
      {id === "anthropic" && <p className="intelligence-secondary">Use a dedicated API key. Requests are billed separately from a Claude subscription.</p>}
      {id === "chrome" && <p className="intelligence-secondary">{chrome === "unavailable" ? "The Prompt API is unavailable in this browser." : chrome === "available" ? "The on-device model is ready." : "Testing may download Chrome’s on-device model."}</p>}
      {provider.keyUrl && !connected && <form className="intelligence-key-form" onSubmit={save}>
        <div className="intelligence-field">
          <label htmlFor="pin-ai-key">API key</label>
          <a href={provider.keyUrl} target="_blank" rel="noopener noreferrer" className="intelligence-link">Get API key<span className="sr-only"> (opens in a new tab)</span></a>
          <input id="pin-ai-key" name="provider-key" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false}
            value={key} maxLength={512} onChange={(event) => setKey(event.currentTarget.value)} disabled={busy} />
        </div>
        <Button type="submit" disabled={!key.trim() || busy}>{id === "gemini" ? "Agree and save key" : "Save key"}</Button>
        {id === "gemini" && <p className="intelligence-secondary intelligence-terms">For eligible developer projects, age 18+. By saving, you accept the <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noopener noreferrer">Gemini API terms<span className="sr-only"> (opens in a new tab)</span></a>.</p>}
      </form>}
      {ready && <div className="intelligence-connection">
        <span>{connected ? "Key saved on this device" : ""}</span>
        <div className="intelligence-actions">
          {connected && <Button tone="quiet" disabled={busy} onClick={() => {
            act(() => removeProviderKey(id), "Key removed.");
          }}>Remove key</Button>}
          <Button tone="secondary" disabled={!settings.enabled || paused || busy || limited} onClick={test}>Test connection</Button>
        </div>
      </div>}
    </section>
    {settings.configured.some((item) => PROVIDERS[item].paid) && settings.configured.length > 1 &&
      <label className="intelligence-check"><input type="checkbox" checked={settings.allowPaidFallback} disabled={busy}
        onChange={(event) => { const allowPaidFallback = event.currentTarget.checked; act(() => updateIntelligence({ allowPaidFallback })); }} />
        Allow paid fallback providers
      </label>}
    <div aria-live="polite" className={feedback?.error ? "form-error" : "intelligence-secondary"}>{feedback?.text ?? (busy ? "Working…" : "")}</div>
  </div>;
}
