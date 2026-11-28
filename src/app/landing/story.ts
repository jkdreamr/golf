import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { clamp01 } from "./motion";

export const chapters = [
  { id: "start", label: "Pin", at: 0 },
  { id: "chapter-scorecard", label: "Scorecard", at: .18 },
  { id: "chapter-signature", label: "Signature", at: .36 },
  { id: "chapter-trends", label: "Trends", at: .54 },
  { id: "chapter-practice", label: "Practice", at: .73 },
  { id: "finish", label: "Finish", at: .94 }
] as const;

const staticQuery = "(prefers-reduced-motion: reduce), (max-width: 767px) and (max-height: 650px), (max-height: 450px)";
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => clamp01(t) ** 2 * (3 - 2 * clamp01(t));

export function useStory(trackRef: RefObject<HTMLDivElement | null>, stageRef: RefObject<HTMLDivElement | null>) {
  const [active, setActive] = useState(0);
  const navigate = useRef<(index: number) => void>(undefined);
  const jump = useCallback((index: number) => navigate.current?.(index), []);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    if (!track || !stage) return;

    const staticMode = matchMedia(staticQuery);
    const beats = Array.from(stage.querySelectorAll<HTMLElement>("[data-beat]"));
    const faces = Array.from(stage.querySelectorAll<HTMLElement>("[data-product]"));
    const titles = beats.map((beat) => beat.querySelector<HTMLElement>(".yardage-copy :is(h1, h2)")!);
    const shell = stage.querySelector<HTMLElement>(".yardage-shell__glass")!;
    const pose = shell.parentElement!;
    const relief = stage.querySelector<SVGElement>("[data-relief]")!;
    const camera = stage.querySelector<HTMLImageElement>("[data-camera]")!;
    const drawings = [faces[2].querySelector<SVGElement>("[data-draw]")!, faces[3].querySelector<SVGElement>("[data-draw]")!];
    const nativeCamera = CSS.supports("view-timeline-name: --flight") && CSS.supports("animation-range: contain")
      && CSS.supports("animation-timeline: --flight");
    if (nativeCamera) camera.dataset.timeline = "";
    let frame = 0;
    let inView = true;
    let measure = true;
    let start = 0;
    let travel = 1;
    let progress = -1;
    let previousTime = 0;
    let shellWidth = 1;
    let previousBeat = -1;
    let previousLeft = -1;
    let pendingFocus = -1;
    let dimensions: { width: number; height: number }[] = [];

    function activate(index: number, exclusive: boolean) {
      if (index !== previousBeat) {
        previousBeat = index;
        setActive(index);
      }
      const exiting = document.activeElement?.closest<HTMLElement>("[data-beat]");
      beats.forEach((beat, i) => { beat.inert = exclusive && index !== i; });
      if (exclusive && exiting && exiting !== beats[index]) titles[index].focus({ preventScroll: true });
    }

    function render(p: number) {
      let right = chapters.findIndex(({ at }) => at > p);
      if (right < 0) right = chapters.length - 1;
      const left = right - 1;
      const raw = clamp01((p - chapters[left].at) / (chapters[right].at - chapters[left].at));
      const phase = smooth((raw - .22) / .56);
      const selected = phase < .5 ? left : right;
      const outgoing = 1 - smooth(phase / .54);
      const incoming = smooth((phase - .46) / .54);

      if (left !== previousLeft) {
        beats.forEach((beat, i) => { beat.style.visibility = i === left || i === right ? "" : "hidden"; });
        previousLeft = left;
      }
      if (selected !== previousBeat) activate(selected, true);
      beats[left].style.setProperty("--presence", String(outgoing));
      beats[left].style.setProperty("--drift", `${-18 * (1 - outgoing)}px`);
      beats[right].style.setProperty("--presence", String(incoming));
      beats[right].style.setProperty("--drift", `${18 * (1 - incoming)}px`);

      const { width, height } = dimensions[left];
      const next = dimensions[right];
      shell.style.transform = `scale(${mix(width, next.width, phase) / shellWidth}, ${mix(height, next.height, phase) / 360})`;
      if (!nativeCamera) camera.style.setProperty("--flight-progress", String(p));
      relief.style.setProperty("--relief-drift", `${mix(56, -40, p)}px`);
      relief.style.setProperty("--relief-opacity", String(.57 * smooth((p - .18) / .19) * (1 - .55 * smooth((p - .72) / .28))));
      const signature = smooth((p - .268) / .092);
      const trend = smooth((p - .452) / .088);
      if (left === 1 || left === 2) drawings[0].style.setProperty("--undrawn", String(1 - signature));
      if (left === 2 || left === 3) drawings[1].style.setProperty("--undrawn", String(1 - trend));
    }

    function tick(now: number) {
      frame = 0;
      if (staticMode.matches) {
        const marker = Math.min(260, innerHeight * .38);
        const current = beats.reduce((index, beat, i) => beat.getBoundingClientRect().top <= marker ? i : index, 0);
        activate(current, false);
        return;
      }
      const y = scrollY;
      const needsMeasure = measure;
      if (needsMeasure) {
        const rect = track!.getBoundingClientRect();
        start = rect.top + y;
        travel = Math.max(1, rect.height - stage!.offsetHeight);
        shellWidth = Math.max(1, pose.offsetWidth);
        dimensions = faces.map(({ offsetWidth: width, offsetHeight: height }) => ({ width, height }));
        measure = false;
      }
      const target = clamp01((y - start) / travel);
      const settled = progress < 0 || Math.abs(target - progress) < .0006;
      const elapsed = Math.max(1, now - previousTime);
      const next = settled ? target : mix(progress, target, 1 - Math.exp(-Math.min(elapsed, 85) / 38));
      if (next !== progress || needsMeasure) render(next);
      progress = next;
      previousTime = now;
      if (!settled) schedule();
      else if (pendingFocus >= 0) {
        if (pendingFocus === previousBeat) titles[pendingFocus].focus({ preventScroll: true });
        // Native smooth scrolling may not have begun when the first frame runs.
        if (pendingFocus === previousBeat) pendingFocus = -1;
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function invalidate() {
      measure = true;
      schedule();
    }

    function setMode() {
      stage!.dataset.motion = staticMode.matches ? "static" : "scrub";
      previousBeat = -1;
      previousLeft = -1;
      progress = -1;
      pendingFocus = -1;
      measure = true;
      if (staticMode.matches) {
        for (const beat of beats) {
          beat.inert = false;
          beat.style.visibility = "";
        }
      }
      cancelAnimationFrame(frame);
      tick(performance.now());
    }

    function onScroll() {
      if (inView || pendingFocus >= 0) schedule();
    }

    function cancelChapterFocus() {
      pendingFocus = -1;
    }

    const intersection = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      schedule();
    });
    const resize = new ResizeObserver(invalidate);
    intersection.observe(track);
    [track, stage, ...faces].forEach((element) => resize.observe(element));
    window.addEventListener("scroll", onScroll, { passive: true });
    stage.addEventListener("pointerdown", cancelChapterFocus, { capture: true, passive: true });
    staticMode.addEventListener("change", setMode);

    function go(index: number, instant = false) {
      if (staticMode.matches) {
        beats[index].scrollIntoView({ behavior: "instant", block: "start" });
        titles[index].focus({ preventScroll: true });
        return;
      }
      const rect = track!.getBoundingClientRect();
      const top = rect.top + scrollY + (rect.height - stage!.offsetHeight) * chapters[index].at;
      pendingFocus = index;
      window.scrollTo({ top, behavior: instant ? "instant" : "smooth" });
      schedule();
    }

    setMode();
    navigate.current = go;
    const requested = new URLSearchParams(location.search).get("chapter");
    const initial = chapters.findIndex(({ id }) => id === requested);
    if (initial >= 0) go(initial, true);

    return () => {
      navigate.current = undefined;
      cancelAnimationFrame(frame);
      intersection.disconnect();
      resize.disconnect();
      window.removeEventListener("scroll", onScroll);
      stage.removeEventListener("pointerdown", cancelChapterFocus, true);
      staticMode.removeEventListener("change", setMode);
    };
  }, [trackRef, stageRef]);

  return { active, jump };
}
