import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import type { FairwayResult, HoleRecord, Round, StatField } from "../../domain/types";
import { Dialog, Icon } from "../common";
import { Button } from "../ui/primitives";
import { tooManyPutts, type HolePatch } from "./hole-entry";

type Change = { index: number; changes: HolePatch };
type Value = string | number | boolean | null;
type Column = {
  id: string; label: string; name: string;
  read: (hole: HoleRecord) => Value;
  update: (value: Value, hole: HoleRecord) => HolePatch;
  readOnly?: (hole: HoleRecord) => boolean;
  options?: [value: string, label: string][];
  boolean?: boolean;
  minimum?: number; maximum?: number; whole?: boolean;
};

const directions: NonNullable<Column["options"]> = [
  ["hit", "Hit"], ["left", "Left"], ["right", "Right"], ["short", "Short"], ["long", "Long"], ["other", "Other"]
];
function numberColumn(id: "score" | "putts" | "penalties", label: string, minimum: number): Column {
  return { id, label, name: id, minimum, maximum: 99, whole: true, read: (hole) => hole[id], update: (value) => ({ [id]: value }) };
}
function customColumn(field: StatField): Column {
  return {
    id: "custom:" + field.id, name: field.label, label: field.unit ? `${field.label} (${field.unit})` : field.label,
    read: (hole) => hole.customValues[field.id] ?? null,
    update: (value, hole) => ({ customValues: { ...hole.customValues, [field.id]: value } }),
    options: field.kind === "boolean" ? [["true", "Yes"], ["false", "No"]]
      : field.kind === "category" ? field.choices.map((choice) => [choice, choice]) : undefined,
    boolean: field.kind === "boolean",
    minimum: field.kind === "rating" ? field.min ?? 1 : field.kind === "number" ? field.min ?? -Infinity : undefined,
    maximum: field.kind === "rating" ? field.max ?? 5 : field.kind === "number" ? field.max ?? undefined : undefined,
    whole: field.kind === "rating"
  };
}

function parseCell(raw: string, column: Column): Value {
  if (raw === "") return null;
  const trimmed = raw.trim();
  if (column.options) {
    const lower = trimmed.toLocaleLowerCase();
    const match = column.options.find(([value, label]) => [value, label].some((part) => part.toLocaleLowerCase() === lower));
    if (!match) throw new Error("Choose a listed value.");
    if (column.boolean) return match[0] === "true";
    return match[0];
  }
  if (column.minimum !== undefined) {
    const value = Number(trimmed);
    if (!trimmed || !Number.isFinite(value) || value < column.minimum || value > (column.maximum ?? Infinity) || (column.whole && !Number.isInteger(value))) {
      throw new Error(Number.isFinite(column.minimum) && column.maximum !== undefined ? `Enter a ${column.whole ? "whole number" : "number"} from ${column.minimum} to ${column.maximum}.` : "Enter a valid number.");
    }
    return value;
  }
  if (raw.length > 180) throw new Error("Enter at most 180 characters.");
  return raw;
}

function clipboardRows(text: string): string[][] {
  const source = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  if (!source) return [];
  const rows: string[][] = [[""]];
  let inQuotes = false;
  for (let i = 0; i < source.length; i++) {
    const row = rows.at(-1)!;
    const char = source[i];
    if (char === '"' && (inQuotes || !row.at(-1))) {
      if (inQuotes && source[i + 1] === '"') { row[row.length - 1] += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (!inQuotes && char === "\t") row.push("");
    else if (!inQuotes && char === "\n") rows.push([""]);
    else row[row.length - 1] += char;
  }
  if (inQuotes) throw new Error("A pasted cell has an unclosed quote.");
  return rows;
}

export function Spreadsheet({ round, order, selected, tournament, status, blocked, canUndo, onSelect, onRecord, onBatch, onRetry, onClose, onHoleMode, onUndo, onFinish }: {
  round: Round; order: number[]; selected: number; tournament: boolean; status: string; blocked: boolean; canUndo: boolean;
  onSelect: (index: number) => void; onRecord: (change: HolePatch, index: number) => void; onBatch: (changes: Change[]) => void;
  onRetry: () => void; onClose: () => void; onHoleMode: () => void; onUndo: () => void; onFinish?: () => void;
}) {
  const [input, setInput] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [anchor, setAnchor] = useState({ row: Math.max(0, order.indexOf(selected)), column: 0 });
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<{ values: string[][]; changes: Change[] } | null>(null);
  const table = useRef<HTMLDivElement>(null);
  const columns: Column[] = [numberColumn("score", "Strokes", 1), numberColumn("putts", "Putts", 0)];
  if (!tournament) columns.push(
    { id: "gir", label: "GIR", name: "GIR", boolean: true, read: (hole) => hole.greenInRegulation, options: [["true", "Yes"], ["false", "No"]], update: (value) => ({ greenInRegulation: value as boolean | null, approachMiss: null }) },
    { id: "fairway", label: "Fairway", name: "fairway", read: (hole) => hole.fairway, options: directions, readOnly: (hole) => hole.par !== 4 && hole.par !== 5, update: (value) => ({ fairway: value as FairwayResult }) },
    numberColumn("penalties", "Penalties", 0), ...round.templateFields.map(customColumn)
  );
  const recorded = order.filter((index) => round.holes[index].played).length;
  const selectedRow = Math.max(0, order.indexOf(selected));
  function scrollToRow(row: number) {
    const region = table.current;
    const target = region?.querySelector<HTMLElement>(`tr[data-row="${row}"]`);
    if (!region || !target) return;
    region.scrollTop += target.getBoundingClientRect().top - region.getBoundingClientRect().top;
  }
  function navigateRow(row: number) {
    setAnchor({ row, column: 0 });
    setPreview(null);
    setNotice("");
    onSelect(order[row]);
    scrollToRow(row);
  }

  function previewPaste(text: string, from = anchor) {
    setPasteOpen(true);
    setInput(text);
    setPreview(null);
    setNotice("");
    try {
      const rows = clipboardRows(text);
      if (!rows.length) throw new Error("Paste cells to preview.");
      if (from.row + rows.length > order.length || rows.some((row) => from.column + row.length > columns.length)) {
        throw new Error("The pasted cells extend beyond this scorecard.");
      }
      const changes: Change[] = [];
      for (const [offset, row] of rows.entries()) {
        const index = order[from.row + offset];
        let hole = round.holes[index];
        let patch: HolePatch = {};
        for (const [columnOffset, raw] of row.entries()) {
          const column = columns[from.column + columnOffset];
          try {
            if (column.readOnly?.(hole)) {
              if (raw !== "") throw new Error("Fairways require a known par 4 or 5.");
              continue;
            }
            const value = parseCell(raw, column);
            if (value === column.read(hole)) continue;
            const update = column.update(value, hole);
            patch = { ...patch, ...update };
            hole = { ...hole, ...update };
          } catch (cause) {
            throw new Error(`Hole ${hole.number}, ${column.label.toLocaleLowerCase()}. ${(cause as Error).message}`);
          }
        }
        if (tooManyPutts(hole) && ("score" in patch || "putts" in patch)) throw new Error(`Hole ${hole.number}. Putts exceed strokes.`);
        if (Object.keys(patch).length) changes.push({ index, changes: patch });
      }
      setPreview({ changes, values: rows });
    } catch (cause) { setNotice((cause as Error).message); }
  }

  function handlePaste(event: ClipboardEvent<HTMLElement>, row: number, column: number) {
    const text = event.clipboardData.getData("text/plain");
    if (!/[\t\n\r]/.test(text)) return;
    event.preventDefault();
    const from = { row, column };
    setAnchor(from);
    previewPaste(text, from);
  }

  function moveFocus(event: KeyboardEvent<HTMLElement>, row: number, column: number) {
    const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
    const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
    if (event.key !== "Enter" && !((horizontal || vertical) && event.altKey)) return;
    const step = horizontal ? event.key === "ArrowLeft" ? -1 : 1 : event.key === "ArrowUp" || event.shiftKey ? -1 : 1;
    const table = event.currentTarget.closest("table");
    for (let next = horizontal ? column + step : row + step; next >= 0 && next < (horizontal ? columns.length : order.length); next += step) {
      const target = table?.querySelector<HTMLElement>(`[data-sheet-row="${horizontal ? row : next}"][data-sheet-col="${horizontal ? next : column}"]:not(:disabled)`);
      if (!target) continue;
      event.preventDefault();
      target.focus();
      if (!horizontal && matchMedia("(max-width: 719px)").matches) scrollToRow(next);
      return;
    }
  }

  return <Dialog title="Spreadsheet" className="play-sheet" onClose={onClose}>
    <div className="play-sheet__toolbar">
      <p>{round.courseName}<span> · {recorded} of {order.length} entered</span></p>
      <Button tone="secondary" onClick={() => { setPasteOpen(!pasteOpen); setPreview(null); setNotice(""); }}>Paste cells</Button>
    </div>
    <div className="play-sheet__mobile-nav">
      <Button tone="quiet" aria-label="Previous spreadsheet hole" disabled={selectedRow === 0} onClick={() => navigateRow(selectedRow - 1)}><Icon name="chevron" size={18} /></Button>
      <label><span className="sr-only">Spreadsheet hole</span><select value={selectedRow} onChange={(event) => navigateRow(Number(event.target.value))}>
        {order.map((index, row) => <option value={row} key={index}>Hole {round.holes[index].number}{round.holes[index].played ? " · Entered" : ""}</option>)}</select></label>
      <Button tone="quiet" aria-label="Next spreadsheet hole" disabled={selectedRow === order.length - 1} onClick={() => navigateRow(selectedRow + 1)}><Icon name="chevron" size={18} /></Button>
    </div>
    {pasteOpen && <section className="play-sheet__paste" aria-label="Paste preview">
      <label className="field"><span>Paste from hole {round.holes[order[anchor.row]]?.number}, {columns[anchor.column]?.label.toLocaleLowerCase()}</span><textarea rows={3} value={input} onChange={(event) => { setInput(event.target.value); setPreview(null); setNotice(""); }} /></label>
      {notice && <p role="alert" className="form-error">{notice}</p>}
      {preview && <div role="status"><strong>{preview.changes.length ? `${preview.changes.length} ${preview.changes.length === 1 ? "hole" : "holes"} to update` : "No changes"}</strong>
        <div className="play-sheet__preview"><table aria-label="Pasted cells">
          <thead><tr><th scope="col">Hole</th>{columns.slice(anchor.column, anchor.column + Math.max(...preview.values.map((row) => row.length))).map((column) => <th key={column.id} scope="col">{column.label}</th>)}</tr></thead>
          <tbody>{preview.values.map((cells, row) => <tr key={row}><th scope="row">{round.holes[order[anchor.row + row]].number}</th>{cells.map((raw, col) => <td key={col}>{raw || "—"}</td>)}</tr>)}</tbody>
        </table></div>
      </div>}
      <div className="play-sheet__paste-actions"><Button tone="secondary" onClick={() => previewPaste(input)}>Preview paste</Button>
        {preview && <Button disabled={!preview.changes.length} onClick={() => { onBatch(preview.changes); setPasteOpen(false); setInput(""); setPreview(null); }}>Apply paste</Button>}
        <Button tone="quiet" onClick={() => { setPasteOpen(false); setPreview(null); }}>Cancel</Button></div>
    </section>}
    <div className="play-sheet__table" ref={table} tabIndex={0} role="region" aria-label="Spreadsheet round entry">
      <table>
        <thead><tr><th scope="col">Hole</th><th scope="col">Par</th>{columns.map((column) => <th key={column.id} scope="col">{column.label}</th>)}</tr></thead>
        <tbody>{order.map((index, row) => {
          const hole = round.holes[index];
          return <tr key={hole.number} data-row={row} data-current={index === selected} data-recorded={hole.played}>
            <th scope="row">{hole.number}</th><td className="play-sheet__par">{hole.par ?? "—"}</td>
            {columns.map((column, col) => {
              const invalid = column.id === "putts" && tooManyPutts(hole);
              const props = {
                "aria-label": `Hole ${hole.number} ${column.name}`,
                "data-sheet-row": row, "data-sheet-col": col,
                disabled: column.readOnly?.(hole),
                value: column.read(hole) === null ? "" : String(column.read(hole)),
                onKeyDown: (event: KeyboardEvent<HTMLElement>) => moveFocus(event, row, col),
                onPaste: (event: ClipboardEvent<HTMLElement>) => handlePaste(event, row, col),
                onFocus: () => { if (!pasteOpen) setAnchor({ row, column: col }); onSelect(index); },
                onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
                  if (!event.target.validity.valid) return;
                  const value = parseCell(event.target.value, column);
                  if (value !== column.read(hole)) {
                    setPreview(null);
                    setNotice("");
                    onRecord(column.update(value, hole), index);
                  }
                }
              };
              return <td key={column.id}><span className="play-sheet__cell-label" aria-hidden="true">{column.label}</span>
                {column.options ? <select {...props}><option value="">—</option>{column.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
                  : <input {...props} aria-invalid={invalid || undefined} type={column.minimum !== undefined ? "number" : "text"}
                    inputMode={column.minimum !== undefined ? column.whole ? "numeric" : "decimal" : undefined}
                    min={Number.isFinite(column.minimum) ? column.minimum : undefined} max={column.maximum} step={column.whole ? 1 : "any"} maxLength={180} />}
                {invalid && <span className="form-error">Putts exceed strokes.</span>}
              </td>;
            })}
          </tr>;
        })}</tbody>
      </table>
    </div>
    {blocked && <p className="form-error" role="status">{status} <Button tone="quiet" onClick={onRetry}>Retry save</Button></p>}
    <footer className="play-sheet__footer">
      <Button tone="quiet" onClick={onHoleMode}>Hole by hole</Button>
      <Button tone="quiet" disabled={!canUndo} onClick={onUndo}>Undo last change</Button>
      {onFinish && <Button disabled={!recorded || blocked} onClick={onFinish}>Finish round</Button>}
    </footer>
  </Dialog>;
}
