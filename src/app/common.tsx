import { useEffect, useId, useRef, type PropsWithChildren, type ReactNode } from "react";

const iconPaths = {
  game: "M3 3v18h18M7 14l4-4 4 3 5-6",
  journal: "M4 19V5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1 0-4h14M8 7h8M8 11h6",
  practice: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
  plus: "M12 5v14M5 12h14",
  close: "m6 6 12 12M6 18 18 6",
  chevron: "m9 18 6-6-6-6",
  search: "M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M10 2h4l.6 2.4 2 .9 2.2-1.3 2.8 2.8-1.3 2.2.9 2L24 12l-2.8 1-.9 2 1.3 2.2-2.8 2.8-2.2-1.3-2 .9L14 22h-4l-.6-2.4-2-.9-2.2 1.3-2.8-2.8 1.3-2.2-.9-2L0 12l2.8-1 .9-2-1.3-2.2 2.8-2.8 2.2 1.3 2-.9L10 2Z"
};

export function Icon({ name, size = 22 }: { name: keyof typeof iconPaths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]} /></svg>;
}

export function ListRow({ title, detail, value, onClick, label }: { title: string; detail?: string; value?: ReactNode; onClick: () => void; label?: string }) {
  return <button type="button" className="v3-row" onClick={onClick} aria-label={label}>
    <span className="v3-row__copy"><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
    {value}<Icon name="chevron" size={16} />
  </button>;
}

export function Fullscreen({ label, onClose, className, children }: PropsWithChildren<{ label: string; onClose: () => void; className?: string }>) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} className={`v3-fullscreen ${className ?? ""}`} aria-label={label} onCancel={(event) => { event.preventDefault(); onClose(); }}>{children}</dialog>;
}

export function SignedScore({ score }: { score: number | null }) {
  return <>{score === null ? "–" : score === 0 ? "E" : score > 0 ? `+${score}` : `−${Math.abs(score)}`}</>;
}

export function PinMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M11 4v24m0-22c6-4 12-1 12 3s-6 6-12 3" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Dialog({
  title,
  onClose,
  children,
  className = ""
}: PropsWithChildren<{ title: string; onClose: () => void; className?: string }>) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = ref.current;
    if (element && !element.open) element.showModal();
    return () => {
      if (element?.open) element.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="dialog__header">
        <h2 id={titleId}>{title}</h2>
        <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function InlineNotice({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "success" | "warning" }) {
  return <p className={`notice notice--${tone}`} role="status">{children}</p>;
}

export function EmptyState({
  eyebrow,
  title,
  children,
  action
}: PropsWithChildren<{ eyebrow?: string; title: string; action?: ReactNode }>) {
  return (
    <section className="empty-state">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2>{title}</h2>
      {children && <p className="empty-state__copy">{children}</p>}
      {action}
    </section>
  );
}

export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }): string {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(date));
}

export function formatPercent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

export function formatNumber(value: number | null, digits = 1): string {
  return value === null ? "—" : new Intl.NumberFormat(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}

export function openInNewTab(url: string): void {
  window.open(url, "_blank", "noopener,noreferrer");
}
