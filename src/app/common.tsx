import { useEffect, useRef, type PropsWithChildren, type ReactNode } from "react";

import { ContourMark, Icon } from "./ui/icons";
export { Icon };
export { Sheet as Dialog } from "./ui/sheet";
export { EmptyState } from "./ui/primitives";

export function ListRow({ title, detail, value, onClick, label }: { title: string; detail?: string; value?: ReactNode; onClick: () => void; label?: string }) {
  return <button type="button" className="pin-row" onClick={onClick} aria-label={label}>
    <span className="pin-row__copy"><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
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
  return <dialog ref={ref} className={`pin-fullscreen ${className ?? ""}`} aria-label={label} onCancel={(event) => { event.preventDefault(); onClose(); }}>{children}</dialog>;
}

export function SignedScore({ score }: { score: number | null }) {
  return <>{score === null ? "–" : score === 0 ? "E" : score > 0 ? `+${score}` : `−${Math.abs(score)}`}</>;
}

export const PinMark = ContourMark;

export function InlineNotice({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "success" | "warning" }) {
  return <p className={`notice notice--${tone}`} role="status">{children}</p>;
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
