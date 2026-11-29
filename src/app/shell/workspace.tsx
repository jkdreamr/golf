import { useEffect, useLayoutEffect, useRef, useState, type PropsWithChildren } from "react";
import type { Round } from "../../domain/types";
import { formatDate } from "../common";
import { Icon, ContourMark } from "../ui/icons";
import { routeHref, type Page, type Route } from "./router";
import { useWorkspaceMotion } from "./workspace-motion";
import "../home/workspace.css";

export const primaryDestinations = [{ id: "play", name: "Play", icon: "home", key: "H" }, { id: "practice", name: "Practice", icon: "practice", key: "P" }, { id: "history", name: "Game", icon: "journal", key: "G" }] as const;
export function primaryHref(id: (typeof primaryDestinations)[number]["id"] | "settings") {
  return id === "history" ? routeHref(id, { view: "game" }) : routeHref(id);
}

function useWorkspaceScroll(page: Page) {
  const current = useRef(page);
  const positions = useRef(new Map<Page, number>());

  useEffect(() => {
    const original = history.scrollRestoration;
    history.scrollRestoration = "manual";
    function remember() { positions.current.set(current.current, window.scrollY); }
    window.addEventListener("scroll", remember, { passive: true });
    return () => {
      history.scrollRestoration = original;
      window.removeEventListener("scroll", remember);
    };
  }, []);

  useLayoutEffect(() => {
    if (current.current === page) return;
    current.current = page;
    const top = positions.current.get(page) ?? 0;
    window.scrollTo({ top, behavior: "instant" });
  }, [page]);
}

export function Workspace({ route, standalone, inspector, children }: PropsWithChildren<{
  route: Route; standalone: boolean; inspector?: Round;
}>) {
  const { page } = route;
  useWorkspaceScroll(page);
  const destination = page === "record" || page === "courses" || page === "yardage" ? "play" : page === "demo" || page === "viz" ? "history" : page;
  const canvas = useRef<HTMLDivElement>(null);
  const swipe = useWorkspaceMotion(canvas, route, standalone);
  const [compactTitle, setCompactTitle] = useState("");

  useEffect(() => {
    const root = canvas.current;
    if (!root) return;
    const viewport = matchMedia("(max-width: 720px)");
    const updateTitle = () => {
      const title = viewport.matches ? root.querySelector(".page-content h1") : null;
      setCompactTitle(title && title.getBoundingClientRect().bottom <= 44 ? title.textContent ?? "" : "");
    };
    const observer = new MutationObserver(updateTitle);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    window.addEventListener("scroll", updateTitle, { passive: true });
    viewport.addEventListener("change", updateTitle);
    updateTitle();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", updateTitle);
      viewport.removeEventListener("change", updateTitle);
    };
  }, [page]);

  return <div className="workspace pin-app" data-vaul-drawer-wrapper="" data-standalone={standalone || undefined} data-source-panel={inspector ? "" : undefined}>
    <div className="workspace-compact-title" aria-hidden="true" hidden={!compactTitle}>{compactTitle}</div>
    <aside className="workspace-sidebar workspace-rail" aria-label="Workspace">
      <a href="#play" className="brand" aria-label="Pin home"><span className="brand-mark"><ContourMark size={24} /></span><span>Pin<span className="brand-period">.</span></span></a>
      <nav className="workspace-nav" aria-label="Main navigation">
        {primaryDestinations.map(({ id, name, icon, key }) => <a href={primaryHref(id)} key={id} data-nav={id} aria-current={destination === id ? "page" : undefined} aria-keyshortcuts={key}><Icon name={icon} size={20} /><span>{name}</span></a>)}
      </nav>
      <a href="#settings" className="workspace-settings" aria-current={page === "settings" ? "page" : undefined}><Icon name="settings" size={19} /><span>Settings</span></a>
    </aside>
    <div className="workspace-canvas" ref={canvas}>{children}</div>
    {swipe && <div className="workspace-swipe-edge" aria-hidden="true" {...swipe} />}
    {inspector && <aside className="workspace-inspector" aria-label="Source record inspector">
      <h2>Source record</h2>
        <p><strong>{inspector.courseName}</strong></p>
        <p>{formatDate(inspector.startedAt)} · {inspector.holeCount} holes{inspector.teeName ? " · " + inspector.teeName : ""}</p>
        <a href={routeHref(page === "viz" || page === "demo" ? "demo" : "history", { round: inspector.id })} className="button button--secondary">Open scorecard</a>
    </aside>}
  </div>;
}
