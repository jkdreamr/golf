import type { ButtonHTMLAttributes, PropsWithChildren, ReactNode } from "react";
import { ContourMark } from "./icons";

export function Button({ tone = "primary", className = "", type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "primary" | "secondary" | "quiet" }) {
  return <button type={type} className={`button button--${tone} ${className}`} {...props} />;
}

export function Tile({ selected, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return <button type="button" aria-pressed={selected} className={`segment ${className}`} {...props} />;
}

export function NumberPad({ label, values, value, onChange }: { label: string; values: readonly number[]; value: number | null; onChange: (value: number) => void }) {
  return <div className="number-pad" role="group" aria-label={label}>
    {values.map((number) => <Tile key={number} selected={value === number} onClick={() => onChange(number)}>{number}</Tile>)}
  </div>;
}

export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return <div className="segmented-control" role="group" aria-label={label}>
    {options.map((option) => <Tile key={option.id} selected={option.id === value} onClick={() => onChange(option.id)}>{option.label}</Tile>)}
  </div>;
}

export function InsetGroup({ children, label }: PropsWithChildren<{ label?: string }>) {
  return <div className="pin-group" role={label ? "group" : undefined} aria-label={label}>{children}</div>;
}

export function List({ children, label }: PropsWithChildren<{ label?: string }>) {
  return <ul className="pin-list" aria-label={label}>{children}</ul>;
}

export function Stat({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return <div className="pin-stat"><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>;
}

export function Skeleton({ label = "Loading" }: { label?: string }) {
  return <div className="pin-skeleton" role="status"><span className="sr-only">{label}</span><i /><i /><i /></div>;
}

export function Toast({ children, onDismiss }: PropsWithChildren<{ onDismiss?: () => void }>) {
  return <div className="pin-toast"><div role="status">{children}</div>{onDismiss && <Button tone="quiet" onClick={onDismiss}>Dismiss</Button>}</div>;
}

export function EmptyState({ eyebrow, title, children, action }: PropsWithChildren<{ eyebrow?: string; title: string; action?: ReactNode }>) {
  return <section className="empty-state">
    <ContourMark size={34} />
    {eyebrow && <p className="eyebrow">{eyebrow}</p>}
    <h2>{title}</h2>
    {children && <p className="empty-state__copy">{children}</p>}
    {action}
  </section>;
}
