import { ChartNoAxesCombined, ChevronRight, House, Notebook, Plus, Search, Settings, Target, X } from "lucide-react";

const icons = { home: House, game: ChartNoAxesCombined, journal: Notebook, practice: Target, plus: Plus, close: X, chevron: ChevronRight, search: Search, settings: Settings };

export function Icon({ name, size = 22 }: { name: keyof typeof icons; size?: number }) {
  const Glyph = icons[name];
  return <Glyph size={size} strokeWidth={1.65} aria-hidden="true" />;
}

export function ContourMark({ size = 28 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M29 16c0 7-5 12-12 13C8 30 3 24 3 17S7 4 14 3c8-1 15 5 15 13Z M24 16c0 5-3 7-8 8-5 0-8-2-8-7s3-9 7-9c5-1 9 3 9 8Z M19 16c0 2-1 4-3 4s-3-1-3-3 1-4 3-4 3 1 3 3Z" stroke="currentColor" strokeWidth="1.65" />
  </svg>;
}
