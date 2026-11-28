import { useSyncExternalStore } from "react";

export type Page = "landing" | "home" | "game" | "journal" | "practice" | "focus" | "data" | "courses" | "demo" | "record" | "viz" | "yardage";
export type Route = { page: Page; recordId?: string; sessionId?: string; catalogCourseId?: string };
const pages: readonly Page[] = ["home", "game", "journal", "practice", "focus", "data", "courses", "demo", "record", "viz", "yardage"];
type StandaloneNavigator = Navigator & { standalone?: boolean };

export function isStandalone() {
  return matchMedia("(display-mode: standalone)").matches || (navigator as StandaloneNavigator).standalone === true;
}

export function parseRoute(hash: string, standalone = false): Route {
  const [path, query] = hash.replace(/^#\/?/, "").split("?", 2);
  const params = new URLSearchParams(query);
  const round = /^(record|round)\/([^/]+)$/.exec(path);
  const session = /^practice\/session\/([^/]+)$/.exec(path);
  if (round) return { page: round[1] === "record" ? "record" : "journal", recordId: new URLSearchParams("id=" + round[2].replaceAll("+", "%2B")).get("id") ?? undefined };
  if (session) return { page: "practice", sessionId: new URLSearchParams("id=" + session[1].replaceAll("+", "%2B")).get("id") ?? undefined };
  const page = path === "settings" ? "data" : pages.find((item) => item === path) ?? (path || standalone ? "home" : "landing");
  if (page === "yardage") return { page, catalogCourseId: params.get("course") || undefined };
  return { page, recordId: params.get("round") || undefined, sessionId: params.get("session") || undefined };
}

export function routeHref(page: Page, params?: Record<string, string>) {
  return page === "landing" ? "/" : `#${page}${params ? "?" + new URLSearchParams(params) : ""}`;
}

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => { window.removeEventListener("hashchange", callback); window.removeEventListener("popstate", callback); };
}

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => location.hash || (/^\/viz\/?$/.test(location.pathname) ? "#viz" : ""));
  return parseRoute(hash, isStandalone());
}
