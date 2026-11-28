import { useEffect, useId, useRef, type PropsWithChildren } from "react";
import { Icon } from "./icons";

export function Sheet({ title, onClose, children, className = "" }: PropsWithChildren<{
  title: string; onClose: () => void; className?: string;
}>) {
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ id: number; y: number; time: number } | null>(null);
  const titleId = useId();

  useEffect(() => {
    const element = ref.current;
    const trigger = document.activeElement;
    if (element && !element.open) element.showModal();
    return () => {
      if (element?.open) element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  function resetDrag() {
    drag.current = null;
    ref.current?.removeAttribute("data-dragging");
    ref.current?.style.removeProperty("--sheet-offset");
  }

  return <dialog ref={ref} className={`dialog pin-glass ${className}`} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="sheet-handle" aria-hidden="true"
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, y: event.clientY, time: performance.now() };
        ref.current?.setAttribute("data-dragging", "");
      }}
      onPointerMove={(event) => {
        if (drag.current?.id !== event.pointerId) return;
        ref.current?.style.setProperty("--sheet-offset", Math.max(0, event.clientY - drag.current.y) + "px");
      }}
      onPointerUp={(event) => {
        if (drag.current?.id !== event.pointerId) return;
        const distance = event.clientY - drag.current.y;
        const speed = distance / Math.max(1, performance.now() - drag.current.time);
        resetDrag();
        if (distance >= 100 || (distance >= 40 && speed > .55)) onClose();
      }}
      onLostPointerCapture={resetDrag} />
    <header className="dialog__header">
      <h2 id={titleId}>{title}</h2>
      <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose}><Icon name="close" size={18} /></button>
    </header>
    {children}
  </dialog>;
}
