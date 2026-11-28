import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../data/database";
import { makeTemplate } from "../../data/templates";
import type { StatField, StatTemplate } from "../../domain/types";
import { Dialog } from "../common";

const kinds: StatField["kind"][] = ["number", "boolean", "category", "rating", "text"];
function newField(): StatField {
  return { id: crypto.randomUUID(), label: "", kind: "number", unit: "", choices: [], min: null, max: null };
}

export function TemplateManager() {
  const templates = useLiveQuery(() => db.templates.orderBy("name").toArray(), []) ?? [];
  const [editor, setEditor] = useState<StatTemplate | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function open(template: StatTemplate) {
    setError("");
    setEditor(template);
  }

  function changeField(id: string, values: Partial<StatField>) {
    setEditor((current) => current && { ...current, fields: current.fields.map((field) => field.id === id ? { ...field, ...values } : field) });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editor) return;
    const fields = editor.fields.map((field) => ({
      ...field, label: field.label.trim(), unit: field.unit.trim(), choices: [...new Set(field.choices.map((item) => item.trim()).filter(Boolean))],
      min: field.kind === "rating" ? 1 : null, max: field.kind === "rating" ? 5 : null
    }));
    if (!editor.name.trim() || fields.some((field) => !field.label || (field.kind === "category" && !field.choices.length))) {
      setError("Give each field a label and add choices for categorical fields.");
      return;
    }
    setBusy(true);
    try {
      const previous = await db.templates.get(editor.id);
      const versionedFields = fields.map((field) => {
        const original = previous?.fields.find((item) => item.id === field.id);
        return field.kind === "number" && original && original.unit.trim() !== field.unit ? { ...field, id: crypto.randomUUID() } : field;
      });
      await db.templates.put({ ...editor, name: editor.name.trim(), fields: versionedFields, updatedAt: new Date().toISOString() });
      setEditor(null);
    } catch {
      setError("This template could not be saved.");
    } finally { setBusy(false); }
  }

  return <section className="explorer-panel form-stack">
    <div className="page-heading--row"><div><h2>Stat templates</h2><p>Changes apply to new rounds. Earlier scorecards keep their original fields.</p></div>
      <button className="button button--secondary" onClick={() => open(makeTemplate("", [newField()]))}>New Template</button></div>
    <div>{templates.map((template) => <div key={template.id} className="journal-row"><span>{template.name}</span>
      <button className="button button--quiet" onClick={() => open(template.isSystem ? makeTemplate(`${template.name} copy`, template.fields.map((field) => ({ ...field, id: crypto.randomUUID() }))) : template)}>{template.isSystem ? "Customize a Copy" : "Edit Template"}</button>
    </div>)}</div>
    {editor && <Dialog title="Stat template" onClose={() => setEditor(null)}><form className="form-stack" onSubmit={(event) => void save(event)}>
      {error && <p className="form-error" role="alert">{error}</p>}
      <label className="field"><span>Template Name</span><input required maxLength={60} value={editor.name} onChange={(event) => setEditor({ ...editor, name: event.target.value })} /></label>
      {editor.fields.map((field, index) => <fieldset className="form-stack" key={field.id}><legend>Field {index + 1}</legend>
        <div className="form-grid form-grid--two">
          <label className="field"><span>Label</span><input required maxLength={50} value={field.label} onChange={(event) => changeField(field.id, { label: event.target.value })} /></label>
          <label className="field"><span>Type</span><select value={field.kind} onChange={(event) => changeField(field.id, { kind: event.target.value as StatField["kind"], id: crypto.randomUUID() })}>{kinds.map((kind) => <option key={kind}>{kind}</option>)}</select></label>
        </div>
        {field.kind === "category" && <label className="field"><span>Choices (comma-separated)</span><input required value={field.choices.join(",")} onChange={(event) => changeField(field.id, { choices: event.target.value.split(",") })} /></label>}
        {field.kind === "number" && <label className="field"><span>Unit (optional)</span><input maxLength={15} value={field.unit} onChange={(event) => changeField(field.id, { unit: event.target.value })} /></label>}
        <button className="text-button" type="button" onClick={() => setEditor({ ...editor, fields: editor.fields.filter((item) => item.id !== field.id) })}>Remove Field {index + 1}</button>
      </fieldset>)}
      <div className="dialog__actions"><button className="button button--quiet" type="button" onClick={() => setEditor({ ...editor, fields: [...editor.fields, newField()] })}>Add Field</button><button className="button button--primary" disabled={busy}>Save Template</button></div>
    </form></Dialog>}
  </section>;
}
