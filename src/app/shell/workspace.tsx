import type { PropsWithChildren } from "react";
import type { PracticeSession, Round } from "../../domain/types";
import { formatDate } from "../common";
import { Icon, ContourMark } from "../ui/icons";
import { routeHref, type Page } from "./router";

const links = [{ id: "home", name: "Home" }, { id: "game", name: "Game" }, { id: "practice", name: "Practice" }, { id: "journal", name: "Journal" }] as const;

export function Workspace({ page, standalone, round, practice, onRecord, onSearch, inspector, children }: PropsWithChildren<{
  page: Page; standalone: boolean; round?: Round; practice?: PracticeSession; inspector?: Round; onRecord: () => void; onSearch: () => void;
}>) {
  const resume = round && (!practice || Date.parse(round.updatedAt) >= Date.parse(practice.updatedAt))
    ? { title: round.courseName, label: "Resume active round", href: routeHref("record", { round: round.id }) }
    : practice ? { title: practice.routineName, label: "Resume active practice", href: routeHref("practice", { session: practice.id }) } : null;

  return <div className="workspace pin-app" data-standalone={standalone || undefined} data-has-session={resume ? "" : undefined}>
    <aside className="workspace-sidebar" aria-label="Workspace">
      <a href="#home" className="brand" aria-label="Pin home"><span className="brand-mark"><ContourMark size={24} /></span><span>Pin<span className="brand-period">.</span></span></a>
      <button className="workspace-search" onClick={onSearch}><Icon name="search" size={18} /><span>Search</span><kbd>⌘ K</kbd></button>
      <nav className="workspace-nav" aria-label="Main navigation">
        {links.map(({ id, name }) => <a href={routeHref(id)} key={id} data-nav={id} aria-current={page === id ? "page" : undefined}><Icon name={id} size={20} /><span>{name}</span></a>)}
        <button className="button button--primary workspace-record" aria-label="Record" onClick={onRecord}><Icon name="plus" size={24} /><span>Record</span></button>
      </nav>
      {resume && <a className="workspace-resume" href={resume.href} aria-label={resume.label}><span>Resume session</span><strong>{resume.title}</strong><Icon name="chevron" size={16} /></a>}
      <a href="#data" className="workspace-settings" aria-current={page === "data" ? "page" : undefined}><Icon name="settings" size={19} /><span>Settings</span></a>
    </aside>
    <div className="workspace-canvas">{children}</div>
    <aside className="workspace-inspector" aria-label="Source record inspector">
      <h2>Source record</h2>
      {inspector ? <>
        <p><strong>{inspector.courseName}</strong></p>
        <p>{formatDate(inspector.startedAt)} · {inspector.holeCount} holes{inspector.teeName ? " · " + inspector.teeName : ""}</p>
        <a href={routeHref(page, { round: inspector.id })} className="button button--secondary">Open scorecard</a>
      </> : <p>{page === "game" || page === "demo" ? "Scrub the chart to inspect a round." : "Open a round to see its source details."}</p>}
    </aside>
  </div>;
}
