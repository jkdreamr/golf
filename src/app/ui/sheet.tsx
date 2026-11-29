import { useEffect, useLayoutEffect, useRef, useState, type PropsWithChildren } from "react";
import { Drawer } from "vaul";
import { Icon } from "./icons";

const tallSnapPoints = [0.56, 0.88];

export function Sheet({ title, onClose, children, className = "" }: PropsWithChildren<{
  title: string; onClose: () => void; className?: string;
}>) {
  const trigger = useRef(document.activeElement);
  const [container, setContainer] = useState<HTMLDialogElement | null>();
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const snap = className.includes("ps-log") && matchMedia("(max-width: 720px)").matches;

  useLayoutEffect(() => {
    setContainer(document.querySelector<HTMLDialogElement>("dialog.pin-fullscreen"));
  }, []);

  useEffect(() => {
    const element = trigger.current;
    return () => {
      if (element instanceof HTMLElement && element.isConnected) element.focus({ preventScroll: true });
    };
  }, []);

  if (container === undefined) return null;

  return <Drawer.Root open onOpenChange={(open) => { if (!open) onClose(); }} container={container}
    closeThreshold={0.2} handleOnly autoFocus noBodyStyles={!!container}
    shouldScaleBackground={!container && !reduceMotion && matchMedia("(max-width: 720px)").matches} setBackgroundColorOnScale={false}
    snapPoints={snap ? tallSnapPoints : undefined} defaultOpen={snap}>
    <Drawer.Portal>
      <Drawer.Overlay className="pin-drawer-overlay" />
      <Drawer.Content className={`dialog pin-glass pin-drawer ${className}`} aria-describedby={undefined}
        onCloseAutoFocus={(event) => event.preventDefault()}>
        <Drawer.Handle className="sheet-handle" preventCycle={!snap} />
        <header className="dialog__header">
          <Drawer.Title>{title}</Drawer.Title>
          <Drawer.Close asChild><button className="icon-button" type="button" aria-label="Close dialog"><Icon name="close" size={18} /></button></Drawer.Close>
        </header>
        <div className="pin-drawer__body">{children}</div>
      </Drawer.Content>
    </Drawer.Portal>
  </Drawer.Root>;
}
