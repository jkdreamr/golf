import { useId, useState } from "react";
import type { PropsWithChildren } from "react";

export function VizData({ label, children }: PropsWithChildren<{ label: string }>) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <div className="viz-data">
    <button className="text-button" type="button" aria-controls={id} aria-expanded={open}
      onClick={() => setOpen((previous) => !previous)}><span aria-hidden="true">{open ? "▾" : "▸"}</span>{label}</button>
    <div id={id} hidden={!open}>{open && children}</div>
  </div>;
}
