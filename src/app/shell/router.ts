import { useSyncExternalStore } from "react";

export type Page = "landing" | "home" | "game" | "journal" | "practice" | "data" | "courses" | "demo" | "record";
export type Route = { page: Page; recordId?: string; sessionId?: string };
const pages: readonly Page[] = ["home", "game", "journal", "practice", "data", "courses", "demo", "record"];
type StandaloneNavigator = Navigator & { standalone?: boolean };

export function isStandalone() {
  return matchMedia("(display-mode: standalone)").matches || (navigator as StandaloneNavigator).standalone === true;
}

export function parseRoute(hash: string, standalone = false): Route {
  const [path, query] = hash.replace(/^#\/?/, "").split("?", 2);
  const params = new URLSearchParams(query);
  const page = path === "settings" ? "data" : pages.find((item) => item === path) ?? (path || standalone ? "home" : "landing");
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
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  return parseRoute(hash, isStandalone());
}
