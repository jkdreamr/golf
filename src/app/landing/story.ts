import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

export const chapters = [
  { id: "start", label: "Pin", at: 0 },
  { id: "chapter-scorecard", label: "Scorecard", at: .18 },
  { id: "chapter-signature", label: "Signature", at: .36 },
  { id: "chapter-trends", label: "Trends", at: .54 },
  { id: "chapter-practice", label: "Practice", at: .73 },
  { id: "finish", label: "Finish", at: .94 }
] as const;

const staticQuery = "(prefers-reduced-motion: reduce), (max-width: 767px) and (max-height: 740px), (max-height: 650px)";
const mobileQuery = "(max-width: 767px)";
const mobileLift = [0, -24, 0, -24, -24, 0];
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (n: number) => n * n * (3 - 2 * n);
const last = chapters.length - 1;

export function useStory(trackRef: RefObject<HTMLDivElement | null>, stageRef: RefObject<HTMLDivElement | null>) {
  const [active, setActive] = useState(0);
  const navigate = useRef<(index: number) => void>(undefined);
  const jump = useCallback((index: number) => navigate.current?.(index), []);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    if (!track || !stage) return;

    const still = matchMedia(staticQuery);
    const mobile = matchMedia(mobileQuery);
    const beats = Array.from(stage.querySelectorAll<HTMLElement>("[data-beat]"));
    const faces = Array.from(stage.querySelectorAll<HTMLElement>("[data-product]"));
    const titles = beats.map((beat) => beat.querySelector<HTMLElement>(".yardage-copy :is(h1, h2)")!);
    const shell = stage.querySelector<HTMLElement>(".yardage-shell__glass")!;
    const camera = stage.querySelector<HTMLImageElement>("[data-camera]")!;
    let frame = 0;
    let dirty = true;
    let start = 0;
    let travel = 1;
    let progress = -1;
    let current = -1;
    let pendingFocus = -1;
    let dimensions: { width: number; height: number }[] = [];
    let shellWidth = 1;
    let shellHeight = 1;
    let staticOffsets: number[] = [];

    function activate(index: number) {
      const exiting = document.activeElement?.closest<HTMLElement>("[data-beat]");
      beats.forEach((beat, i) => { beat.inert = !still.matches && index !== i; });
      stage!.dataset.chapter = String(index);
      current = index;
      setActive(index);
      if (!still.matches && exiting && exiting !== beats[index]) titles[index].focus({ preventScroll: true });
    }

    function render(p: number) {
      const upper = chapters.findIndex(({ at }) => at > p);
      const right = upper < 0 ? last : upper;
      const left = right - 1;
      const t = smooth(clamp((p - chapters[left].at) / (chapters[right].at - chapters[left].at)));
      const index = t < .5 ? left : right;
      if (index !== current) activate(index);

      const turn = Math.sin(t * Math.PI);
      const lift = mobile.matches ? mix(mobileLift[left], mobileLift[right], t) : 0;
      const tilt = `translate3d(0, ${lift}px, 0) perspective(1400px) rotateY(${turn * (left % 2 ? -13 : 13)}deg) rotateX(${-6 * turn}deg)`;
      const a = dimensions[left];
      const b = dimensions[right] ?? a;
      const width = mix(a.width, b.width, t) * (1 - .06 * turn);
      const height = mix(a.height, b.height, t) * (1 - .06 * turn);
      shell.style.transform = `${tilt} scale(${width / shellWidth}, ${height / shellHeight})`;
      if (faces[index]) {
        const { width: w, height: h } = dimensions[index];
        faces[index].style.transform = `${tilt} scale(${width / w}, ${height / h})`;
      }
      camera.style.transform = `translate3d(${p * -2}%, ${p * -3}%, 0) scale(${1.02 + p * .21})`;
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
          dimensions = faces.map(({ offsetWidth, offsetHeight }) => ({
            width: Math.max(1, offsetWidth), height: Math.max(1, offsetHeight)
          }));
          shellWidth = Math.max(1, shell.offsetWidth);
          shellHeight = Math.max(1, shell.offsetHeight);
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
      current = -1;
      pendingFocus = -1;
      dirty = true;
      if (still.matches) {
        for (const element of [camera, shell, ...faces]) element.removeAttribute("style");
      }
      cancelAnimationFrame(frame);
      tick();
    }

    function cancelChapterFocus() {
      pendingFocus = -1;
    }

    function go(index: number, instant = false) {
      if (still.matches) {
        beats[index].scrollIntoView({ behavior: "instant", block: "start" });
        titles[index].focus({ preventScroll: true });
      } else {
        pendingFocus = index;
        window.scrollTo({ top: start + travel * chapters[index].at, behavior: instant ? "instant" : "smooth" });
        schedule();
      }
    }

    const resize = new ResizeObserver(invalidate);
    [track, stage, ...faces].forEach((element) => resize.observe(element));
    window.addEventListener("scroll", schedule, { passive: true });
    stage.addEventListener("pointerdown", cancelChapterFocus, { capture: true, passive: true });
    still.addEventListener("change", setMode);
    setMode();
    navigate.current = go;
    const requested = new URLSearchParams(location.search).get("chapter");
    const index = chapters.findIndex(({ id }) => id === requested);
    if (index >= 0) go(index, true);

    return () => {
      navigate.current = undefined;
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      stage.removeEventListener("pointerdown", cancelChapterFocus, true);
      still.removeEventListener("change", setMode);
    };
  }, [trackRef, stageRef]);

  return { active, jump };
}
