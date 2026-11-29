import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { getCoursePack, type CoursePack, type HoleMap } from "../../data/course-catalog";
import type { HoleRecord } from "../../domain/types";
import { fitHole } from "./hole-map";
import { drawTerrain, fair, greenShape, land } from "./recorder-terrain";
import type { HolePatch } from "./hole-entry";

type Point = readonly [number, number];

export function useRecorderPack(id?: string) {
  const [pack, setPack] = useState<CoursePack>();
  useEffect(() => {
    if (!id) return;
    let active = true;
    void getCoursePack(id).then(({ pack }) => { if (active) setPack(pack); }, () => {});
    return () => { active = false; };
  }, [id]);
  return pack?.id === id ? pack : undefined;
}

const leftRough = "M91 463C149 489 227 444 279 415C284 464 245 488 220 521C201 547 199 568 210 591C168 608 104 632 56 611C56 562 81 518 91 463Z";
const rightRough = "M422 346C461 327 517 326 566 345C588 406 551 451 532 474C507 509 501 542 477 569C445 560 410 536 377 511C424 474 425 425 422 346Z";
const missedGreen = "M495 221C523 210 558 220 585 242C575 269 570 303 567 324C537 320 510 308 477 299C476 278 489 245 495 221Z";
const greenHit = "M323 151Q367 110 435 132L480 168Q496 205 474 229Q411 268 346 254Q323 224 323 151Z";
const layers = ["course", "wood", "tree_row", "tree", "water", "cartpath", "fairway", "tee", "bunker", "green"];
const box = (x: number, y: number, width: number, height: number) => `M${x} ${y}h${width}v${height}h-${width}Z`;

function TerrainTarget({ name, selected, shape, hit, onTap, art, children }: {
  name: string; selected?: boolean; shape: string; hit?: string; onTap: () => void; art?: ReactNode; children?: ReactNode;
}) {
  return <g role="button" tabIndex={0} aria-label={name} aria-pressed={selected} onClick={onTap}
    onKeyDown={(event) => {
      if (event.key === " ") event.preventDefault();
      if (event.key === "Enter" && !event.repeat) onTap();
    }}
    onKeyUp={(event) => { if (event.key === " ") { event.preventDefault(); onTap(); } }}>
    {art ?? <path className="recorder-course__glaze" d={shape} />}
    <path className="recorder-course__hit" d={hit ?? shape} />
    {children}
  </g>;
}

export function RecorderCourse({ hole, map, tournament = false, result = null, flying, onEdit, onRemoveLastPutt }: {
  hole: Pick<HoleRecord, "number" | "par" | "yardage"> & Partial<Pick<HoleRecord, "fairway" | "greenInRegulation" | "putts">>;
  map?: HoleMap; tournament?: boolean; result?: number | null; flying?: boolean;
  onEdit?: (patch: HolePatch) => void;
  onRemoveLastPutt?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const id = useId();
  const { number, par, yardage, fairway = null, greenInRegulation: gir = null, putts = null } = hole;
  const interactive = result === null && onEdit;
  useLayoutEffect(() => {
    if (map) return;
    const root = document.documentElement;
    const systemTheme = matchMedia("(prefers-color-scheme: dark)");
    const paint = () => {
      const dark = root.dataset.theme === "dark" || (!root.dataset.theme && systemTheme.matches);
      if (canvas.current) drawTerrain(canvas.current, dark ? "dark" : "light", number, par, yardage);
    };
    paint();
    const observer = new MutationObserver(paint);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    systemTheme.addEventListener("change", paint);
    return () => {
      observer.disconnect();
      systemTheme.removeEventListener("change", paint);
    };
  }, [map, number, par, yardage]);

  const fit = map && fitHole(map, 466, 554);
  const scale = fit?.fit ?? 1;
  const x = fit ? 320 - fit.x * scale : 0;
  const y = fit ? 421 - fit.y * scale : 0;
  const project = ([px, py]: Point): Point => [x + px * scale, y + py * scale];
  const tee: Point = map ? project(map.tee) : [258, 626];
  const green: Point = map ? project(map.target) : [403, 213];
  const [gx, gy] = green;
  const fairwayPoint: Point = map ? [(tee[0] + gx) / 2, (tee[1] + gy) / 2] : [326, 445];
  const [fx, fy] = fairwayPoint;
  const left: Point = map ? [fx - 99, fy] : [155, 500];
  const right: Point = map ? [fx + 99, fy] : [493, 444];
  const miss: Point = map ? [gx > 420 ? gx - 108 : gx + 108, gy + 50] : [513, 268];
  const landing = tournament ? null : fairway === "left" ? left : fairway === "right" ? right : fairway === "hit" ? fairwayPoint : null;
  const approach = tournament || gir === null ? null : gir ? green : miss;
  const ball = approach ?? landing;
  const path = ([a, b]: Point, [c, d]: Point) => `M${a} ${b}Q${(a+c)/2} ${Math.min(b,d)-32} ${c} ${d}`;
  const fairways = map?.surfaces.filter((surface) => surface.type === "fairway") ?? [];
  const greenAreas = map?.surfaces.filter((surface) => surface.type === "green") ?? [];
  const transform = `translate(${x} ${y}) scale(${scale})`;
  const mappedTarget = (surfaces: HoleMap["surfaces"]) => surfaces.length > 0 &&
    <g transform={transform} clipPath={`url(#${id}-map)`} aria-hidden="true">
      {surfaces.map(({ d }, i) => <g key={i}>
        <path className="recorder-course__glaze" d={d}/>
        <path className="recorder-course__hit" d={d}/>
      </g>)}
    </g> || undefined;
  const count = putts ?? 0;
  const dots = Array.from({ length: Math.min(count, 9) }, (_, i) => [
    map ? gx-11+i%5*5 : gx-50+i%5*12,
    map ? gy-4+Math.floor(i/5)*6 : gy+14+Math.floor(i/5)*11+i%5,
  ] as const);
  const lastDot = dots.at(-1);
  const selection = approach ? gir ? "Hit green" : "Missed green" :
    landing ? fairway === "left" ? "Left rough" : fairway === "right" ? "Right rough" : "Fairway" : null;

  return <div className="recorder-course" data-flight={flying || undefined} data-mapped={!!map || undefined}>
    {!map && <canvas ref={canvas} width={1280} height={1520} aria-hidden="true" />}
    <svg viewBox="0 0 640 760" role={interactive ? "group" : undefined}
      aria-label={interactive ? "Record on the course" : undefined} aria-hidden={!interactive || undefined}>
      <defs>
        <clipPath id={id}><path d={land}/></clipPath>
        {map && <clipPath id={id + "-map"}><path d={land} transform={`scale(${1 / scale}) translate(${-x} ${-y})`}/></clipPath>}
        <pattern id={id + "-mow"} width="25" height="25" patternUnits="userSpaceOnUse" patternTransform="rotate(-16)">
          <rect width="25" height="12.5" className="recorder-course__stripe"/>
        </pattern>
      </defs>
      {map && <g aria-hidden="true">
        <path d={land} transform="translate(8 26)" className="recorder-course__edge" />
        <g clipPath={`url(#${id})`}>
          <path d={land} className="recorder-course__rough" />
          <g transform={transform}>
            {layers.flatMap((type) => map.surfaces.flatMap((surface, i) => surface.type !== type ? [] :
              <path key={i} d={surface.d} className={`recorder-course__surface recorder-course__surface--${type}`} />))}
          </g>
          <g transform={transform} fill={`url(#${id}-mow)`}>
            {fairways.map(({ d }, i) => <path key={i} d={d}/>)}
          </g>
        </g>
      </g>}
      {interactive && !tournament && <>
        {(par === 4 || par === 5) && <>
          <TerrainTarget name="Left rough" shape={map ? box(left[0]-44, fy-50, 88, 100) : leftRough}
            selected={fairway === "left"} onTap={() => onEdit({ fairway: "left" })}/>
          <TerrainTarget name="Right rough" shape={map ? box(right[0]-44, fy-50, 88, 100) : rightRough}
            selected={fairway === "right"} onTap={() => onEdit({ fairway: "right" })}/>
          <TerrainTarget name="Fairway" shape={map ? box(fx-46, fy-53, 92, 106) : fair}
            art={mappedTarget(fairways)}
            selected={fairway === "hit"} onTap={() => onEdit({ fairway: "hit" })}/>
        </>}
        <TerrainTarget name="Missed green in regulation" shape={map ? box(miss[0]-44, miss[1]-44, 88, 88) : missedGreen}
          selected={gir === false} onTap={() => onEdit({ greenInRegulation: false })}/>
        <TerrainTarget name="Hit green in regulation" shape={map ? box(gx-39, gy-52, 78, 54) : greenShape}
          hit={map ? box(gx-44, gy-65, 88, 92) : greenHit} art={mappedTarget(greenAreas)}
          selected={gir === true} onTap={() => onEdit({ greenInRegulation: true })}/>
      </>}
      <g className="recorder-course__route" aria-hidden="true">
        {!ball && map ? <path d={map.route} transform={`translate(${x} ${y}) scale(${scale})`}/> :
          <path d={path(tee, landing ?? approach ?? fairwayPoint)} data-traced={!!ball || undefined}/>}
        {landing && approach && <path d={path(landing, approach)} data-traced />}
        <circle className="recorder-course__tee" cx={tee[0]} cy={tee[1]} r="8"/>
        <circle className="recorder-course__tee-dot" cx={tee[0]} cy={tee[1]} r="2.5"/>
        <g transform={`translate(${gx} ${gy})`}>
          <ellipse rx="8" ry="4" className="recorder-course__flag-hole"/>
          <path className="recorder-course__flag-pole" d="M0 0v-56l39 13-39 15"/>
          <path className="recorder-course__flag" d="M2 -56l39 12-39 15Z"/>
        </g>
        {ball && <circle key={ball.join(",")} className="recorder-course__ball" cx={ball[0]} cy={ball[1]} r="9"/>}
      </g>
      <g className="recorder-course__marks" aria-hidden="true">
        {dots.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={map ? 3.5 : 5}/>)}
      </g>
      {interactive && (gir !== null || putts !== null) && count < 99 &&
        <TerrainTarget name="Add putt on the green" shape={box(gx+13, gy-21, 74, 76)} onTap={() => onEdit({ putts: count + 1 })}>
          <g className="recorder-course__putt" aria-hidden="true" transform={`translate(${gx+48} ${gy+6})`}>
            <circle r="12"/><path d="M-5 0h10m-5-5v10"/>
          </g>
        </TerrainTarget>}
      {interactive && lastDot &&
        <TerrainTarget name="Remove a putt" shape={box(lastDot[0]-16, lastDot[1]-16, 32, 32)}
          onTap={() => {
            onEdit({ putts: count - 1 });
            if (count === 1) onRemoveLastPutt?.();
          }}/>}
      {result !== null && <g transform={`translate(${gx - 58} ${gy - 52})`}>
        <g className="recorder-course__medal">
          <circle className="recorder-course__medal-edge" cy="7" r="62" />
          <circle r="62" />
          <circle className="recorder-course__medal-ring" r="51" />
          <text y="5" textAnchor="middle" dominantBaseline="middle">{result}</text>
        </g>
      </g>}
    </svg>
    {interactive && selection && <p aria-hidden="true" className="recorder-course__selection">{selection}</p>}
    {map && <a className="recorder-course__credit" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>}
  </div>;
}
