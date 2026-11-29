import { useState, useSyncExternalStore, type PropsWithChildren } from "react";
import { ChevronsDown, ChevronsUp } from "lucide-react";
import { Drawer } from "vaul";
import { Icon } from "../ui/icons";

const mobile = "(max-width: 699px)";
const snapPoints = [.55, 1];
const tallSnapPoints = [.74, 1];

function subscribe(listener: () => void) {
  const query = matchMedia(mobile);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export function useCourseDrawer() {
  return useSyncExternalStore(subscribe, () => matchMedia(mobile).matches, () => false);
}

export function CourseDrawer({ title, onClose, nested, tall, container, children }: PropsWithChildren<{
  title: string; onClose: () => void; nested?: boolean; tall?: boolean; container?: HTMLElement | null;
}>) {
  const points = tall ? tallSnapPoints : snapPoints;
  const [snap, setSnap] = useState<number | string | null>(points[0]);
  const expanded = snap === 1;
  const Root = nested ? Drawer.NestedRoot : Drawer.Root;
  return <Root open onOpenChange={(open) => { if (!open) onClose(); }} noBodyStyles={!!container}
    activeSnapPoint={snap} setActiveSnapPoint={setSnap}
    snapPoints={points} fadeFromIndex={0} handleOnly shouldScaleBackground={!nested} setBackgroundColorOnScale={false}>
    <Drawer.Portal container={container}>
      <Drawer.Overlay className="course-drawer-overlay" />
      <Drawer.Content className="course-drawer" data-nested={nested ? "" : undefined} data-tall={tall ? "" : undefined} data-expanded={expanded ? "" : undefined} aria-describedby={undefined}>
        <Drawer.Handle className="course-drawer-handle" preventCycle />
        <header className="dialog__header">
          <Drawer.Title>{title}</Drawer.Title>
          <div className="course-drawer-actions">
            <button type="button" className="icon-button" aria-label={expanded ? "Collapse drawer" : "Expand drawer"} aria-expanded={expanded} onClick={() => setSnap(expanded ? points[0] : 1)}>
              {expanded ? <ChevronsDown size={18} aria-hidden="true" /> : <ChevronsUp size={18} aria-hidden="true" />}
            </button>
            <Drawer.Close type="button" className="icon-button" aria-label="Close dialog"><Icon name="close" size={18} /></Drawer.Close>
          </div>
        </header>
        <div className="course-drawer-content">{children}</div>
      </Drawer.Content>
    </Drawer.Portal>
  </Root>;
}
