import { useEffect } from "react";
import type { Round } from "../../domain/types";
import { routeHref } from "../shell/router";

export function VizGallery({ onInspect }: { onInspect: (round: Round | undefined) => void }) {
  useEffect(() => {
    onInspect(undefined);
    history.replaceState(history.state, "", `/${routeHref("game")}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, [onInspect]);
  return null;
}
