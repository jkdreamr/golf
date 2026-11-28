import { useMemo, useState, useSyncExternalStore } from "react";
import type { Round } from "../../domain/types";
import { createBackup, parseBackup, restoreBackup } from "../../data/backup";
import { usePracticeRoutines, usePreferences } from "../../data/hooks";
import { getPreferences, updatePreferences } from "../../data/preferences";
import { seedDefaults } from "../../data/templates";
import { columnNames, defaultMapping, exportSheet, importRounds, previewImport, readSheet, type Mapping, type Sheet } from "../../data/spreadsheet";
import { Dialog, Icon, ListRow } from "../common";
import { IntelligenceSettings } from "../focus/intelligence-settings";
import { InsetGroup, Segmented } from "../ui/primitives";
import { TemplateManager } from "./templates";
import "./settings.css";

export function PrintableSheet({ onClose }: { onClose: () => void }) {
  const [holes, setHoles] = useState(18);
  const [course, setCourse] = useState("");
  const [extras, setExtras] = useState("Putts, FIR, GIR, Penalties");
  const [error, setError] = useState("");
  const fields = ["Par", "Score", ...extras.split(",").map((field) => field.trim().slice(0, 20)).filter(Boolean).slice(0, 7)];
  async function savePdf() {
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ orientation: "landscape" });
      const width = 267 / (holes + 1);
      pdf.setFontSize(18);
      pdf.text(course.trim() || "Pin · Golf stat sheet", 15, 22, { maxWidth: 267 });
      pdf.setFontSize(9);
      pdf.text("Date ____________________    Tee ____________________", 15, 36);
      ["Hole", ...fields].forEach((field, row) => {
        const y = 45 + row * 10;
        pdf.rect(15, y, width, 10);
        pdf.text(pdf.splitTextToSize(field, width - 3), 16, y + 4);
        for (let hole = 1; hole <= holes; hole += 1) {
          const x = 15 + width * hole;
          pdf.rect(x, y, width, 10);
          if (!row) pdf.text(String(hole), x + 3, y + 6);
        }
      });
      pdf.text("Notes __________________________________________________________________________________________", 15, 160);
      pdf.save("pin-stat-sheet.pdf");
    } catch {
      setError("The PDF could not be generated.");
    }
  }
  return <Dialog title="Printable stat sheet" onClose={onClose}>
    <div className="form-stack">
      <label className="field"><span>Course</span><input maxLength={80} value={course} onChange={(event) => setCourse(event.target.value)} placeholder="Optional" /></label>
      <label className="field"><span>Holes</span><select value={holes} onChange={(event) => setHoles(Number(event.target.value))}><option>9</option><option>18</option></select></label>
      <label className="field"><span>Extra rows, separated by commas</span><input value={extras} onChange={(event) => setExtras(event.target.value)} /></label>
      <p className="quiet-copy">Rows: {fields.join(" · ")}. The PDF prints in landscape.</p>
      {error && <p role="alert">{error}</p>}
      <button className="button button--primary" onClick={() => void savePdf()}>Download PDF</button>
    </div>
  </Dialog>;
}

export function InstallGuide({ onClose }: { onClose: () => void }) {
  const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const mobile = appleMobile || /Android/.test(navigator.userAgent);
  return <Dialog title="Install Pin" className="pin-sheet" onClose={onClose}>
    <ol className="settings-install-steps">
      {appleMobile ? <><li>Open Pin in Safari and tap <strong>Share</strong>.</li><li>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li></>
        : mobile ? <><li>Open your browser menu.</li><li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>, if available.</li></>
        : <><li>Look for the install icon in the address bar, or open the browser menu.</li><li>Choose <strong>Install Pin</strong>, if available.</li></>}
    </ol>
    <p className="settings-note">Open Pin once online before taking it offline.</p>
  </Dialog>;
}

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function isImportLink() {
  const params = new URLSearchParams(location.hash.split("?")[1]);
  return params.get("section") === "import";
}

function FavoriteRoutines() {
  const routines = usePracticeRoutines();
  const preferences = usePreferences();
  const [optimistic, setOptimistic] = useState<{ previous: typeof preferences; ids: string[] }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const favoriteIds = optimistic && optimistic.previous === preferences ? optimistic.ids : preferences?.favoriteRoutineIds ?? [];

  async function toggleFavorite(id: string, checked: boolean) {
    function apply(ids: string[]) { return checked ? [...new Set([...ids, id])] : ids.filter((favorite) => favorite !== id); }
    setOptimistic({ previous: preferences, ids: apply(favoriteIds) });
    setPending(true);
    setError("");
    try {
      const { favoriteRoutineIds: ids } = await getPreferences();
      await updatePreferences({ favoriteRoutineIds: apply(ids) });
    } catch {
      setOptimistic(undefined);
      setError("Could not update favorites. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (!routines || !preferences) return <p role="status">Loading routines…</p>;
  return <>
    {routines.length ? <InsetGroup>{routines.map((routine) => <label className="settings-favorite" key={routine.id}>
      <span>{routine.name}</span><input type="checkbox" checked={favoriteIds.includes(routine.id)} disabled={pending} onChange={(event) => void toggleFavorite(routine.id, event.target.checked)} />
    </label>)}</InsetGroup> : <p>No routines available.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </>;
}

type Panel = "" | "Appearance" | "Templates" | "Favorite routines" | "Import" | "Export" | "Backup & restore" | "Storage info";
const modes = [{ id: "system", label: "System" }, { id: "light", label: "Light" }, { id: "dark", label: "Dark" }] as const;

export function DataPage({ rounds, onPrint, theme, onThemeChange, onInstall }: { rounds: Round[]; onPrint: () => void; theme: "light" | "dark" | null; onThemeChange: (theme: "light" | "dark" | null) => void; onInstall?: () => void }) {
  const [panel, setPanel] = useState<Panel>("");
  const linkedImport = useSyncExternalStore(subscribeHash, isImportLink);
  const section = linkedImport ? "Import" : panel;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<Mapping>(() => defaultMapping([]));
  const [backup, setBackup] = useState<ReturnType<typeof parseBackup> | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => sheet ? previewImport(sheet, mapping) : null, [sheet, mapping]);
  function closePanel() {
    if (linkedImport) location.replace("#data");
    setPanel("");
    setBackup(null);
    setError("");
  }
  function openPanel(next: Panel) {
    setError("");
    setMessage("");
    setPanel(next);
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    setError("");
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Pin could not complete this action."); }
    finally { setBusy(false); }
  }
  return <div className="page-content settings-book">
    <div className="settings-title"><h1>Settings</h1></div>
    {message && <p role="status" className="notice">{message}</p>}
    <div className="settings-directory">
      <div>
        <section className="settings-section">
          <h2>Preferences</h2>
          <InsetGroup>
            <ListRow title="Appearance" detail={theme === "dark" ? "Dark" : theme === "light" ? "Light" : "System"} onClick={() => openPanel("Appearance")} />
            <ListRow title="Favorite routines" detail="Quick access from Home" onClick={() => openPanel("Favorite routines")} />
            <IntelligenceSettings />
          </InsetGroup>
        </section>
        <section className="settings-section">
          <h2>On the course</h2>
          <InsetGroup>
            <a href="#courses" className="pin-row settings-link"><span className="pin-row__copy"><strong>Courses</strong></span><Icon name="chevron" size={16} /></a>
            <ListRow title="Templates" onClick={() => openPanel("Templates")} />
            <ListRow title="Print stat sheet" onClick={onPrint} />
          </InsetGroup>
        </section>
      </div>
      <div>
        <section className="settings-section">
          <h2>Data</h2>
          <InsetGroup>
            <ListRow title="Import" onClick={() => openPanel("Import")} />
            <ListRow title="Export" onClick={() => openPanel("Export")} />
            <ListRow title="Backup & restore" detail="Pin JSON backup" onClick={() => openPanel("Backup & restore")} />
          </InsetGroup>
        </section>
        <section className="settings-section">
          <h2>This device</h2>
          <InsetGroup>
            <ListRow title="Storage info" onClick={() => openPanel("Storage info")} />
            {onInstall && <ListRow title="Install Pin" onClick={onInstall} />}
          </InsetGroup>
        </section>
      </div>
    </div>
    {section && <Dialog title={section} className="pin-sheet settings-sheet" onClose={() => { if (!busy) closePanel(); }}>
    {section === "Appearance" && <Segmented label="Appearance" options={modes} value={theme ?? "system"} onChange={(mode) => onThemeChange(mode === "system" ? null : mode)} />}
    {section === "Favorite routines" && <FavoriteRoutines />}
    {section === "Templates" && <TemplateManager />}
    {section === "Storage info" && <p className="settings-note">Records stay on this device. Keep a JSON backup before clearing site data or moving devices.</p>}
    {busy && <p role="status">Working…</p>}
    {section === "Import" && <section className="form-stack">
      <label className="field"><span>CSV or XLSX File</span><input disabled={busy} type="file" accept=".csv,.xlsx" onChange={(event) => {
        const file = event.target.files?.[0]; event.target.value = "";
        if (file) void run(async () => { setSheet(null); const next = await readSheet(file); setMapping(defaultMapping(next.headers)); setSheet(next); });
      }} /></label>
      {sheet && preview && <>
        <div className="form-grid form-grid--two">{columnNames.map((name) => <label className="field" key={name}><span>{name}</span><select value={mapping[name]} onChange={(event) => setMapping({ ...mapping, [name]: Number(event.target.value) })}><option value={-1}>Not mapped</option>{sheet.headers.map((header, index) => <option key={index} value={index}>{header}</option>)}</select></label>)}</div>
        <p>{preview.rounds.length} rounds from {sheet.rows.length} rows. Duplicates are matched by Pin Round ID, or by course, local date, tee, and length without an ID.</p>
        {preview.rounds.length > 0 && <ul>{preview.rounds.slice(0, 5).map((round) => <li key={round.id}>{round.courseName} · {round.startedAt.slice(0, 10)} · {round.holes.filter((hole) => hole.played).length} holes</li>)}</ul>}
        {preview.errors.length > 0 && <ul className="form-error">{preview.errors.slice(0, 10).map((text) => <li key={text}>{text}</li>)}</ul>}
        {preview.warnings.length > 0 && <div className="notice" role="status"><strong>Import warnings ({preview.warnings.length})</strong><ul>{preview.warnings.slice(0, 10).map((text) => <li key={text}>{text}</li>)}</ul></div>}
        <button className="button button--primary" disabled={busy || !preview.rounds.length || !!preview.errors.length} onClick={() => void run(async () => {
          const result = await importRounds(preview.rounds); setSheet(null); closePanel(); setMessage(`Imported ${result.added} rounds; skipped ${result.skipped} duplicates.`);
        })}>Import Rounds</button>
      </>}
    </section>}
    {section === "Export" && <section className="form-stack">
      <div className="button-row">
        <button className="button button--secondary" disabled={!rounds.length || busy} onClick={() => void run(() => exportSheet(rounds, "csv"))}>CSV</button>
        <button className="button button--secondary" disabled={!rounds.length || busy} onClick={() => void run(() => exportSheet(rounds, "xlsx"))}>XLSX</button>
      </div>
    </section>}
    {section === "Backup & restore" && <section className="form-stack">
        <button className="button button--primary" disabled={busy} onClick={() => void run(async () => {
          const data = await createBackup();
          const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
          const link = document.createElement("a"); link.href = url; link.download = "pin-backup.json"; link.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        })}>Download Backup</button>
      <p>Restoration replaces every record on this device. Export your current data first.</p>
      <label className="field"><span>Pin JSON Backup</span><input disabled={busy} type="file" accept=".json" onChange={(event) => {
        const file = event.target.files?.[0]; event.target.value = "";
        if (file) void run(async () => { setBackup(null); setBackup(parseBackup(JSON.parse(await file.text()))); });
      }} /></label>
      {backup && <div className="button-row"><button className="button button--quiet" onClick={() => setBackup(null)}>Cancel</button><button className="button button--primary" disabled={busy} onClick={() => void run(async () => { await restoreBackup(backup); await seedDefaults(); closePanel(); setMessage("Backup restored."); })}>Replace local data with backup</button></div>}
    </section>}
    {error && <p role="alert" className="form-error">{error}</p>}
    </Dialog>}
  </div>;
}
