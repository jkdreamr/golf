import { useEffect, useLayoutEffect, useRef, type PropsWithChildren } from "react";
import type { PracticeSession, Round } from "../../domain/types";
import { formatDate } from "../common";
import { Icon, ContourMark } from "../ui/icons";
import { routeHref, type Page } from "./router";
import "../home/workspace.css";

const links = [{ id: "home", name: "Home" }, { id: "game", name: "Game" }, { id: "practice", name: "Practice" }, { id: "journal", name: "Journal" }] as const;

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

export function getActiveSessions(rounds: readonly Round[], sessions: readonly PracticeSession[]) {
  return [
    ...rounds.filter(({ status }) => status === "in-progress").map((round) => ({
      title: round.courseName, kind: "round" as const, updatedAt: round.updatedAt, href: routeHref("record", { round: round.id })
    })),
    ...sessions.filter(({ completedAt }) => completedAt === null).map((session) => ({
      title: session.routineName, kind: "practice" as const, updatedAt: session.updatedAt, href: routeHref("practice", { session: session.id })
    }))
  ].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function Workspace({ page, standalone, rounds = [], sessions = [], onRecord, onSearch, inspector, children }: PropsWithChildren<{
  page: Page; standalone: boolean; rounds?: readonly Round[]; sessions?: readonly PracticeSession[]; inspector?: Round; onRecord: () => void; onSearch: () => void;
}>) {
  useWorkspaceScroll(page);
  const personal = page !== "demo";
  const resume = personal ? getActiveSessions(rounds, sessions)[0] : undefined;
  const searchKey = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";

  return <div className="workspace pin-app" data-standalone={standalone || undefined} data-has-session={resume ? "" : undefined}>
    <aside className="workspace-sidebar workspace-rail" aria-label="Workspace">
      <a href="#home" className="brand" aria-label="Pin home"><span className="brand-mark"><ContourMark size={24} /></span><span>Pin<span className="brand-period">.</span></span></a>
      <button className="workspace-search" onClick={onSearch} aria-keyshortcuts="Meta+K Control+K"><Icon name="search" size={18} /><span>Search</span><kbd aria-hidden="true">{searchKey}</kbd></button>
      <nav className="workspace-nav" aria-label="Main navigation">
        {links.map(({ id, name }) => <a href={routeHref(id)} key={id} data-nav={id} aria-current={page === id ? "page" : undefined} aria-keyshortcuts={name[0]}><Icon name={id} size={20} /><span>{name}</span></a>)}
        <button className="button button--primary workspace-record" aria-label="Record" aria-keyshortcuts="R" onClick={onRecord}><Icon name="plus" size={24} /><span>Record</span></button>
      </nav>
      {resume && <a className="workspace-resume" href={resume.href} aria-label={`Resume active ${resume.kind}`} title={resume.title}><span>{resume.kind === "round" ? "Resume round" : "Resume practice"}</span><strong>{resume.title}</strong><Icon name="chevron" size={16} /></a>}
      <a href="#data" className="workspace-settings" aria-current={page === "data" ? "page" : undefined}><Icon name="settings" size={19} /><span>Settings</span></a>
    </aside>
    <div className="workspace-canvas">{children}</div>
    <aside className="workspace-inspector" aria-label="Source record inspector">
      <h2>Source record</h2>
      {inspector ? <>
        <p><strong>{inspector.courseName}</strong></p>
        <p>{formatDate(inspector.startedAt)} · {inspector.holeCount} holes{inspector.teeName ? " · " + inspector.teeName : ""}</p>
        <a href={routeHref(page === "viz" ? "demo" : page, { round: inspector.id })} className="button button--secondary">Open scorecard</a>
      </> : <p>{page === "game" || page === "demo" ? "Select a point on the chart to see its round." : "No round selected"}</p>}
      {page === "home" && !inspector && <section className="workspace-shortcuts" aria-label="Keyboard shortcuts">
        <h2>Shortcuts</h2>
        <dl>{[["Search", searchKey], ["Record", "R"], ["Game", "G"], ["Practice", "P"], ["Journal", "J"]].map(([name, key]) => <div key={name}><dt>{name}</dt><dd><kbd>{key}</kbd></dd></div>)}</dl>
      </section>}
    </aside>
  </div>;
}
