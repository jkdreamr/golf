import { useId, useState, type PropsWithChildren } from "react";

export function Disclosure({ label, className, children }: PropsWithChildren<{ label: string; className?: string }>) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <div className={className}>
    <button type="button" className="game-disclosure" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>{label}</button>
    {open && <div id={id}>{children}</div>}
  </div>;
}
