import { useId, type PropsWithChildren, type ReactNode } from "react";
import { VizData } from "./viz-data";
import "./instruments.css";

export function Instrument({ title, takeaway, children }: PropsWithChildren<{ title: string; takeaway: ReactNode }>) {
  const id = useId();
  return <section className="viz-instrument" aria-labelledby={id}>
    <header><h2 id={id}>{title}</h2><p>{takeaway}</p></header>
    {children}
  </section>;
}

export function DataTable({ title, columns, rows }: { title: string; columns: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  if (!rows.length) return null;
  return <VizData label={title}>
    <table><caption className="sr-only">{title}</caption>
      <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{rows.map(({ key, cells }) => <tr key={key}><th scope="row">{cells[0]}</th>
        {cells.slice(1).map((cell, i) => <td key={columns[i + 1]}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </VizData>;
}

export function Selector({ label, value, onChange, options }: {
  label: string; value: string; onChange: (value: string) => void; options: [string, string][];
}) {
  return <label className="field viz-instrument-select"><span>{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  </label>;
}
