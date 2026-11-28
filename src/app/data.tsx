import { useMemo, useState } from "react";
import type { Round } from "../domain/types";
import { createBackup, parseBackup, restoreBackup } from "../data/backup";
import { seedDefaults } from "../data/templates";
import { columnNames, defaultMapping, exportSheet, importRounds, previewImport, readSheet, type Mapping, type Sheet } from "../data/spreadsheet";
import { Dialog } from "./common";
import { TemplateManager } from "./templates";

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

export function DataPage({ rounds, onPrint }: { rounds: Round[]; onPrint: () => void }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<Mapping>(() => defaultMapping([]));
  const [backup, setBackup] = useState<ReturnType<typeof parseBackup> | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => sheet ? previewImport(sheet, mapping) : null, [sheet, mapping]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    setError("");
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Pin could not complete this action."); }
    finally { setBusy(false); }
  }
  return <div className="page-content">
    <div className="page-heading"><p className="eyebrow">Local by design</p><h1>Your data</h1><p>Records stay in this browser. Clearing site data, private browsing, or storage eviction can remove them. There is no automatic cross-device sync. Keep a JSON backup.</p></div>
    {message && <p role="status" className="notice">{message}</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <TemplateManager />
    <section className="explorer-panel form-stack">
      <h2>Import Rounds</h2><p>Use one row per hole and the same date, course, and tee for each hole in a round. Extra columns are kept as custom stats.</p>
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
          const result = await importRounds(preview.rounds); setSheet(null); setMessage(`Imported ${result.added} rounds; skipped ${result.skipped} duplicates.`);
        })}>Import Rounds</button>
      </>}
    </section>
    <section className="explorer-panel form-stack">
      <h2>Export or print</h2><p>Spreadsheets contain round holes. JSON includes your full database.</p>
      <div className="button-row">
        <button className="button button--secondary" disabled={!rounds.length || busy} onClick={() => void run(() => exportSheet(rounds, "csv"))}>CSV</button>
        <button className="button button--secondary" disabled={!rounds.length || busy} onClick={() => void run(() => exportSheet(rounds, "xlsx"))}>XLSX</button>
        <button className="button button--secondary" onClick={onPrint}>Printable Sheet</button>
        <button className="button button--primary" disabled={busy} onClick={() => void run(async () => {
          const data = await createBackup();
          const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
          const link = document.createElement("a"); link.href = url; link.download = "pin-backup.json"; link.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        })}>Download Backup</button>
      </div>
    </section>
    <section className="explorer-panel form-stack">
      <h2>Restore backup</h2><p>Restoration replaces every record on this device. Export your current data first.</p>
      <label className="field"><span>Pin JSON Backup</span><input disabled={busy} type="file" accept=".json" onChange={(event) => {
        const file = event.target.files?.[0]; event.target.value = "";
        if (file) void run(async () => { setBackup(null); setBackup(parseBackup(JSON.parse(await file.text()))); });
      }} /></label>
      {backup && <div className="button-row"><button className="button button--quiet" onClick={() => setBackup(null)}>Cancel</button><button className="button button--primary" disabled={busy} onClick={() => void run(async () => { await restoreBackup(backup); await seedDefaults(); setBackup(null); setMessage("Backup restored."); })}>Replace Local Data with Backup</button></div>}
    </section>
  </div>;
}
