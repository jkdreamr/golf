import { useState, useSyncExternalStore, type PropsWithChildren } from "react";
import { Drawer } from "vaul";
import { Icon } from "../ui/icons";

const mobile = "(max-width: 699px)";
const snapPoints = [.55, 1];

function subscribe(listener: () => void) {
  const query = matchMedia(mobile);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export function useCourseDrawer() {
  return useSyncExternalStore(subscribe, () => matchMedia(mobile).matches, () => false);
}

export function CourseDrawer({ title, onClose, nested, children }: PropsWithChildren<{
  title: string; onClose: () => void; nested?: boolean;
}>) {
  const [snap, setSnap] = useState<number | string | null>(snapPoints[0]);
  const Root = nested ? Drawer.NestedRoot : Drawer.Root;
  return <Root open onOpenChange={(open) => { if (!open) onClose(); }}
    activeSnapPoint={snap} setActiveSnapPoint={setSnap}
    snapPoints={snapPoints} fadeFromIndex={0} handleOnly shouldScaleBackground={!nested} setBackgroundColorOnScale={false}>
    <Drawer.Portal>
      <Drawer.Overlay className="course-drawer-overlay" />
      <Drawer.Content className="course-drawer" data-expanded={snap === 1 ? "" : undefined} aria-describedby={undefined}>
        <Drawer.Handle className="course-drawer-handle" preventCycle />
        <header className="dialog__header">
          <Drawer.Title>{title}</Drawer.Title>
          <Drawer.Close className="icon-button" aria-label="Close dialog"><Icon name="close" size={18} /></Drawer.Close>
        </header>
        <div className="course-drawer-content">{children}</div>
      </Drawer.Content>
    </Drawer.Portal>
  </Root>;
}
