import { useEffect, useSyncExternalStore } from "react";

export type Page = "landing" | "play" | "history" | "practice" | "settings" | "courses" | "demo" | "record" | "viz" | "yardage";
type LinkPage = Page | "home" | "game" | "journal" | "focus" | "data";
export type Route = { page: Page; recordId?: string; sessionId?: string; view?: string; catalogCourseId?: string };
const pages: readonly Page[] = ["play", "history", "practice", "settings", "courses", "demo", "record", "viz", "yardage"];
const aliases = { home: "play", game: "history", journal: "history", focus: "practice", data: "settings" } as const;
function defaultView(page: string) { return page === "game" ? "trends" : page === "focus" ? "focus" : undefined; }
type StandaloneNavigator = Navigator & { standalone?: boolean };

export function isStandalone() {
  return matchMedia("(display-mode: standalone)").matches || (navigator as StandaloneNavigator).standalone === true;
}

export function parseRoute(hash: string, standalone = false): Route {
  const [path, query] = hash.replace(/^#\/?/, "").split("?", 2);
  const params = new URLSearchParams(query);
  const round = /^(record|round)\/([^/]+)$/.exec(path);
  const session = /^practice\/session\/([^/]+)$/.exec(path);
  if (round) return { page: round[1] === "record" ? "record" : "history", recordId: new URLSearchParams("id=" + round[2].replaceAll("+", "%2B")).get("id") ?? undefined };
  if (session) return { page: "practice", sessionId: new URLSearchParams("id=" + session[1].replaceAll("+", "%2B")).get("id") ?? undefined };
  const page = Object.hasOwn(aliases, path) ? aliases[path as keyof typeof aliases] : pages.find((item) => item === path) ?? (path || standalone ? "play" : "landing");
  if (page === "yardage") return { page, catalogCourseId: params.get("course") || undefined, ...(params.get("view") === "rehearsal" ? { view: "rehearsal" } : {}) };
  return { page, recordId: params.get("round") || undefined, sessionId: params.get("session") || undefined, view: params.get("view") || defaultView(path) };
}

export function routeHref(page: LinkPage, params?: Record<string, string>) {
  if (page === "landing") return "/";
  const path = Object.hasOwn(aliases, page) ? aliases[page as keyof typeof aliases] : page;
  const query = new URLSearchParams(params);
  const view = defaultView(page);
  if (view && !query.has("view")) query.set("view", view);
  return `#${path}${query.size ? "?" + query : ""}`;
}

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => { window.removeEventListener("hashchange", callback); window.removeEventListener("popstate", callback); };
}

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => location.hash || (/^\/viz\/?$/.test(location.pathname) ? "#viz" : ""));
  useEffect(() => {
    if (hash !== location.hash) return;
    const [path, query] = hash.replace(/^#\/?/, "").split("?", 2);
    if (!Object.hasOwn(aliases, path)) return;
    const canonical = routeHref(path as keyof typeof aliases, Object.fromEntries(new URLSearchParams(query)));
    if (canonical !== hash) {
      history.replaceState(history.state, "", canonical);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    }
  }, [hash]);
  return parseRoute(hash, isStandalone());
}
