import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

export const chapters = [
  { id: "start", label: "Pin", at: 0 },
  { id: "chapter-scorecard", label: "Journal", at: .34 },
  { id: "chapter-trends", label: "Trends", at: .67 },
  { id: "finish", label: "Finish", at: .99 }
] as const;

const staticQuery = "(prefers-reduced-motion: reduce), (max-width: 767px) and (max-height: 740px), (max-height: 650px)";
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => n * n * (3 - 2 * n);
const last = chapters.length - 1;

function iosEase(value: number, from: number, to: number) {
  const x = clamp((value - from) / (to - from));
  if (x === 0 || x === 1) return x;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 12; i++) {
    const t = (lo + hi) / 2;
    const curveX = .96 * (1 - t) ** 2 * t + t ** 3;
    if (curveX < x) lo = t;
    else hi = t;
  }
  const t = (lo + hi) / 2;
  return 2.16 * (1 - t) ** 2 * t + 3 * (1 - t) * t ** 2 + t ** 3;
}

const translate = (x: number, y: number) => `translate3d(${x}%, ${y}%, 0)`;
const rowStarts: Record<string, number> = { "row-1": 0, "row-2": .07, "row-3": .2, "row-4": .28 };

function screenMotion(element: HTMLElement) {
  const part = element.dataset.screenLayer!;
  const row = rowStarts[part];
  let previous = -1;

  return {
    render(phase: number) {
      const progress = row !== undefined ? iosEase(phase, row, row + .28)
        : part === "sheet" ? .52 * iosEase(phase, .12, .49) + .48 * iosEase(phase, .66, .97)
        : iosEase(phase, .22, .64);
      if (progress === previous) return;
      previous = progress;

      if (row !== undefined) {
        element.style.opacity = String(progress);
        element.style.transform = translate((1 - progress) * 23, (1 - progress) * 34);
      } else if (part === "sheet") {
        element.style.transform = translate(0, (1 - progress) * 102);
      } else if (part === "game-body") {
        element.style.transform = translate(0, -2.5 * progress);
      } else {
        element.style.transform = `${translate(140 * progress, 16 * progress)} scale(${1 - .52 * progress})`;
      }
    },
    reset() {
      previous = -1;
      element.style.transform = "";
      if (row !== undefined) element.style.opacity = "";
    }
  };
}

export function useStory(
  trackRef: RefObject<HTMLDivElement | null>,
  stageRef: RefObject<HTMLDivElement | null>,
  navRef: RefObject<HTMLElement | null>
) {
  const navigate = useRef<(index: number, instant: boolean) => void>(undefined);
  const jump = useCallback((index: number, instant: boolean) => navigate.current?.(index, instant), []);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    const nav = navRef.current;
    if (!track || !stage || !nav) return;

    const still = matchMedia(staticQuery);
    const beats = Array.from(stage.querySelectorAll<HTMLElement>("[data-beat]"));
    const phones = beats.map((beat) => beat.querySelector<HTMLElement>("[data-product]"));
    const copies = beats.map((beat) => beat.querySelector<HTMLElement>(".yardage-copy")!);
    const photo = beats[0].querySelector<HTMLElement>(".yardage-course img")!;
    const links = Array.from(nav.querySelectorAll("[data-chapter-link]"));
    const screens = beats.map((beat) => Array.from(beat.querySelectorAll<HTMLElement>("[data-screen-layer]"), screenMotion));
    const titles = beats.map((beat) => beat.querySelector<HTMLElement>(".yardage-copy :is(h1, h2)")!);
    let frame = 0;
    let dirty = true;
    let start = 0;
    let travel = 1;
    let progress = -1;
    let current = -1;
    let pendingFocus = -1;
    let staticOffsets: number[] = [];

    function activate(index: number) {
      beats.forEach((beat, i) => { beat.inert = !still.matches && index !== i; });
      links[current]?.removeAttribute("aria-current");
      if (current < 0 && index !== 0) links[0].removeAttribute("aria-current");
      links[index].setAttribute("aria-current", index ? "location" : "page");
      stage!.dataset.chapter = String(index);
      nav!.dataset.chapter = String(index);
      current = index;
    }

    function render(p: number) {
      const upper = chapters.findIndex(({ at }) => at > p);
      const right = upper < 0 ? last : upper;
      const left = right - 1;
      const t = smooth(clamp((p - chapters[left].at) / (chapters[right].at - chapters[left].at)));
      const index = t < .5 ? left : right;
      if (index !== current) activate(index);

      const phone = phones[index];
      if (phone) {
        const turn = Math.sin(t * Math.PI);
        phone.style.transform = `perspective(1150px) translate3d(0, ${-8 * turn}px, 0) rotateY(${turn * (left % 2 ? -15 : 15)}deg) rotateX(${-6 * turn}deg) scale(${1 - .035 * turn})`;
        copies[index].style.transform = `translate3d(0, ${8 * turn}px, 0)`;
        if (index === 0) photo.style.transform = `scale(${1 + .075 * clamp(p / (chapters[1].at / 2))})`;
        const from = index === 0 ? 0 : (chapters[index - 1].at + chapters[index].at) / 2;
        const to = (chapters[index].at + chapters[index + 1].at) / 2;
        const phase = (p - from) / (to - from);
        for (const layer of screens[index]) layer.render(phase);
      }
    }

    function tick() {
      frame = 0;
      const y = scrollY;
      const resized = dirty;
      if (resized) {
        if (still.matches) {
          staticOffsets = beats.map((beat) => beat.getBoundingClientRect().top + y);
        } else {
          const rect = track!.getBoundingClientRect();
          start = rect.top + y;
          travel = Math.max(1, rect.height - stage!.offsetHeight);
        }
        dirty = false;
      }
      if (still.matches) {
        const marker = y + 100;
        const index = staticOffsets.reduce((active, top, i) => top <= marker ? i : active, 0);
        if (index !== current) activate(index);
        return;
      }
      const next = clamp((y - start) / travel);
      if (next !== progress || resized) render(next);
      progress = next;
      if (pendingFocus >= 0 && Math.abs(next - chapters[pendingFocus].at) < .002) {
        titles[pendingFocus].focus({ preventScroll: true });
        pendingFocus = -1;
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function invalidate() {
      dirty = true;
      schedule();
    }

    function setMode() {
      stage!.dataset.motion = still.matches ? "static" : "scrub";
      links[current]?.removeAttribute("aria-current");
      current = -1;
      pendingFocus = -1;
      dirty = true;
      if (still.matches) {
        for (const phone of phones) phone?.removeAttribute("style");
        for (const copy of copies) copy.style.transform = "";
        photo.style.transform = "";
        for (const screen of screens) for (const layer of screen) layer.reset();
      }
      cancelAnimationFrame(frame);
      tick();
    }

    function cancelChapterFocus() {
      pendingFocus = -1;
    }

    function go(index: number, instant = false, focus = true) {
      if (still.matches) {
        beats[index].scrollIntoView({ behavior: "instant", block: "start" });
        if (focus) titles[index].focus({ preventScroll: true });
      } else {
        pendingFocus = focus ? index : -1;
        window.scrollTo({ top: start + travel * chapters[index].at, behavior: instant ? "instant" : "smooth" });
        schedule();
      }
    }

    const resize = new ResizeObserver(invalidate);
    [track, stage].forEach((element) => resize.observe(element));
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("wheel", cancelChapterFocus, { passive: true });
    stage.addEventListener("pointerdown", cancelChapterFocus, { capture: true, passive: true });
    still.addEventListener("change", setMode);
    setMode();
    navigate.current = go;
    const requested = new URLSearchParams(location.search).get("chapter");
    const index = chapters.findIndex(({ id }) => id === requested);
    if (index >= 0) go(index, true, false);

    return () => {
      navigate.current = undefined;
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("wheel", cancelChapterFocus);
      stage.removeEventListener("pointerdown", cancelChapterFocus, true);
      still.removeEventListener("change", setMode);
    };
  }, [trackRef, stageRef, navRef]);

  return jump;
}
