import { useMemo, useState, type CSSProperties } from "react";
import type { PracticeSession } from "../../domain/types";
import { practiceResults } from "../../stats/explorer";
import { formatNumber } from "../common";
import { carryDensity, carryGap, yardScale } from "./distance-data";
import { DataTable, Instrument, Selector } from "./instrument";
import { percentiles } from "./instrument-data";
import { RollingNumber } from "./motion";
import { svgPoint, useScrub } from "./scrub";
import { PracticeSources } from "./sources";
import { useInstrumentWidth } from "./timeline-plot";

const yd = (value: number) => formatNumber(value, Number.isInteger(value) ? 0 : 1);
const iqr = (band: NonNullable<ReturnType<typeof percentiles>>) => `${yd(band.p25)}–${yd(band.p75)} yd`;

function YardAxis({ scale, unit = true }: { scale: ReturnType<typeof yardScale>; unit?: boolean }) {
  return <div className="viz-yard-axis" aria-hidden="true">
    {scale.ticks.map((tick, index) => <span key={tick} style={{ left: `${scale.x(tick)}%` }}>
      {yd(tick)}{unit && index === scale.ticks.length - 1 ? " yd" : ""}
    </span>)}
  </div>;
}

export function DistanceAtlas({ sessions, demo }: { sessions: PracticeSession[]; demo?: boolean }) {
  const [club, setClub] = useState("");
  const [compare, setCompare] = useState("");
  const [sample, setSample] = useState<{ club: string; index: number }>();
  const rows = useMemo(() => [...practiceResults(sessions).distances.values()].flatMap(({ label, values, eligible, sessions }) => {
    if (!label.endsWith(" · Carry")) return [];
    const band = percentiles(values);
    return [{ club: label.slice(0, -8), band, values: [...values].sort((a, b) => a - b), eligible, sessions, density: band ? carryDensity(values, band) : [] }];
  }).sort((a, b) => (b.band?.median ?? -1) - (a.band?.median ?? -1)), [sessions]);
  const measured = rows.flatMap((row) => row.band ? [{ ...row, band: row.band }] : []);
  const gaps = measured.slice(1).map((row, i) => ({ row, previous: measured[i], ...carryGap(measured[i].band, row.band) }));
  const selected = Math.max(0, measured.findIndex((row) => row.club === club));
  const current = measured[selected], next = gaps[selected];
  const { ref, wide } = useInstrumentWidth(Boolean(current));
  const peers = measured.filter(({ club }) => club !== current?.club);
  const peer = peers.find(({ club }) => club === compare);
  const comparison = current && peer ? carryGap(current.band, peer.band) : null;
  const scale = yardScale(measured.flatMap(({ values, density }) => wide && density.length ? [density[0].carry, density.at(-1)!.carry] : values), 5, !wide);
  const { x } = scale;
  const sampleIndex = sample?.club === current?.club ? Math.min(sample?.index ?? 0, (current?.values.length ?? 1) - 1) : 0;
  const selectedCarry = sample?.club === current?.club ? current?.values[sampleIndex] : undefined;
  const scrub = useScrub(current?.values.length ?? 0, sampleIndex, (index) => {
    if (current) setSample({ club: current.club, index });
  });
  const panel = current && (
    <div className="viz-distance-panel" aria-label="Selected club">
      <h3>{current.club}</h3>
      <p className="viz-distance-value"><strong><RollingNumber value={current.band.median} format={yd} /></strong> yd median</p>
      <label className="viz-carry-sample">
        <span>Recorded Carry{selectedCarry !== undefined && <> · <RollingNumber value={selectedCarry} format={yd} /> yd</>}</span>
        <input {...scrub.range("Recorded Carry", `${yd(current.values[sampleIndex])} yd`, 1)} disabled={current.values.length < 2} />
      </label>
      <dl>
        <div><dt>Middle half</dt><dd>{iqr(current.band)}</dd></div>
        <div><dt>Recorded carries</dt><dd>{current.values.length} of {current.eligible}</dd></div>
        {next && <div><dt>Gap to {next.row.club}</dt><dd>{yd(next.yards)} yd</dd></div>}
        {next?.overlap && <div><dt>Middle-half overlap</dt><dd>{yd(next.overlap.high - next.overlap.low)} yd</dd></div>}
      </dl>
      {gaps.length > 0 && <div className="viz-atlas-pairs">
        <table aria-label="Adjacent club gaps"><thead><tr><th scope="col">Adjacent clubs</th><th scope="col">Gap</th><th scope="col">Overlap</th></tr></thead>
          <tbody>{gaps.map(({ previous, row, yards, overlap }) => <tr key={row.club} data-current={current.club === previous.club}>
            <th scope="row">{previous.club} / {row.club}</th><td>{yd(yards)} yd</td>
            <td>{overlap ? `${yd(overlap.high - overlap.low)} yd` : "—"}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {peers.length > 0 && <div className="viz-atlas-compare">
        <Selector label="Compare with" value={peer?.club ?? ""} onChange={setCompare}
          options={[["", "No comparison"], ...peers.map(({ club }): [string, string] => [club, club])]} />
        {comparison && <p>{yd(Math.abs(comparison.yards))} yd between medians
          {comparison.overlap && ` · ${yd(comparison.overlap.high - comparison.overlap.low)} yd middle-half overlap`}</p>}
      </div>}
      <PracticeSources sessions={current.sessions} demo={demo} />
    </div>
  );
  return <Instrument title="Distance atlas">
    {!current && <p>No carry data</p>}
    {current && <div className="viz-instrument-split viz-atlas">
      <div className="viz-atlas-canvas" ref={ref}>
        <div className="viz-atlas-head" aria-hidden="true"><span>Club</span><span>Carry distribution</span><span>Gap</span></div>
        {measured.map(({ club, band, density, values }, i) => {
          const peak = Math.max(...density.map(({ density }) => density));
          const ridge = density.map(({ carry, density }, j) => `${j ? "L" : "M"}${x(carry)},${35 - 28 * density / peak}`).join("");
          const gap = gaps[i];
          return <div key={club}>
            <button type="button" className="viz-atlas-row" aria-pressed={i === selected} onClick={() => setClub(club)}
              onPointerMove={(event) => {
                if (wide && i !== selected && event.pointerType === "mouse" && (event.movementX || event.movementY)) setClub(club);
              }}
              aria-label={`${club}, ${yd(band.median)} yd median, ${values.length} shots`}>
              <span>{club}</span>
              <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"
                {...(i === selected ? scrub.surface((event) => {
                  const p = svgPoint(event);
                  return p ? values.reduce((best, value, index) => Math.abs(x(value) - p.x) <
                    Math.abs(x(values[best]) - p.x) ? index : best, 0) : null;
                }) : {})}>
                {scale.ticks.map((tick) => <line className="viz-yard-grid" key={tick} x1={x(tick)} x2={x(tick)} y1="0" y2="40" />)}
                <path className="viz-yard-grid" d="M3,35H97" />
                <g className={density.length ? "viz-atlas-ridge" : undefined} style={{ "--ridge-delay": `${Math.min(i, 16) * 22}ms` } as CSSProperties}>
                  {density.length ? <>
                    <path className="viz-ridge-fill" d={`${ridge}L${x(density.at(-1)!.carry)},35H${x(density[0].carry)}Z`} />
                    <path className="viz-ridge-line" d={ridge} />
                    <rect className="viz-ridge-iqr" x={x(band.p25)} width={x(band.p75) - x(band.p25)} y="30" height="5" />
                    <line className="viz-ridge-median" x1={x(band.median)} x2={x(band.median)} y1="26" y2="39" />
                  </> : values.map((value, j) => <line key={j} className="viz-ridge-dot" x1={x(value)} x2={x(value)} y1="32" y2="32" />)}
                </g>
                {i === selected && selectedCarry !== undefined && <path className="viz-carry-cursor"
                  d={`M${x(selectedCarry)} 3V38M${x(selectedCarry) - 1.4} 3h2.8`} />}
              </svg>
            </button>
            {gap && <div className="viz-atlas-gap" aria-hidden="true">
              <svg viewBox="0 0 100 10" preserveAspectRatio="none">
                {scale.ticks.map((tick) => <line className="viz-yard-grid" key={tick} x1={x(tick)} x2={x(tick)} y1="0" y2="10" />)}
                {gap.overlap && <rect className="viz-gap-overlap" x={x(gap.overlap.low)} width={x(gap.overlap.high) - x(gap.overlap.low)} y={wide ? 0 : 3} height={wide ? 10 : 4} />}
                <path className="viz-gap-line" d={`M${x(gap.row.band.median)},8V3H${x(band.median)}V0`} />
              </svg>
              <span>{yd(gap.yards)} yd</span>
            </div>}
            {!wide && i === selected && panel}
          </div>;
        })}
        <div className="viz-atlas-axis"><YardAxis scale={scale} /></div>
      </div>
      {wide && panel}
    </div>}
    <DataTable title="Carry data" columns={["Club", "10th (yd)", "25th", "Median", "75th", "90th", "Recorded", "Eligible"]}
      rows={rows.map(({ club, band, values, eligible }) => ({ key: club, cells: [club, ...(band ? Object.values(band).map(yd) : Array<string>(5).fill("—")), values.length, eligible] }))} />
  </Instrument>;
}

function SwingMark({ index }: { index: number }) {
  if (index === 0) return <circle r="3.5" />;
  const sides = index + 2;
  return <polygon points={Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides - .25) * Math.PI * 2;
    return `${Math.cos(angle) * 4.4},${Math.sin(angle) * 4.4}`;
  }).join(" ")} />;
}

export function WedgeMatrix({ sessions }: { sessions: PracticeSession[] }) {
  const [selection, setSelection] = useState("");
  const { wedges, unlabelledWedges } = useMemo(() => practiceResults(sessions), [sessions]);
  const cells = [...wedges].map(([key, cell]) => [key, { ...cell, band: percentiles(cell.values) }] as const);
  const byKey = new Map(cells);
  const clubs = [...new Set(cells.map(([, { club }]) => club))];
  const swings = [...new Set(cells.map(([, { swing }]) => swing))];
  const active = byKey.get(selection) ?? cells.find(([, cell]) => cell.band)?.[1] ?? cells[0]?.[1];
  const measured = cells.filter(([, { band }]) => band).length;
  const scale = yardScale(cells.flatMap(([, { band }]) => band ? [band.p25, band.p75] : []), 5);
  return <Instrument title="Wedge matrix">
    {!clubs.length && <p>No wedge combinations</p>}
    {swings.length > 0 && <div className="viz-wedge-layout">
      <div className="viz-wedge-key" aria-label="Swing shapes">{swings.map((swing, index) => <span key={swing}>
        <svg viewBox="-6 -6 12 12" aria-hidden="true"><SwingMark index={index} /></svg>{swing}
      </span>)}</div>
      <div className="viz-wedge-plot">
        {clubs.map((club) => {
          let mark = 0;
          return <div className="viz-wedge-row" key={club} data-current={active?.club === club} role="group" aria-label={club}>
            <strong>{club}</strong>
            <div className="viz-wedge-missing">{swings.map((swing, index) => {
              const cell = byKey.get(JSON.stringify([club, swing]));
              return !cell?.band && <svg key={swing} viewBox="-6 -6 12 12" role="img" aria-label={`${club}, ${swing} not recorded`}>
                <SwingMark index={index} />
              </svg>;
            })}</div>
            <div className="viz-wedge-track">
              <svg className="viz-wedge-rail" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true">
                <path className="viz-yard-grid" d="M3,24H97" />
                {scale.ticks.map((tick) => <line className="viz-yard-grid" key={tick} x1={scale.x(tick)} x2={scale.x(tick)} y1="18" y2="30" />)}
                {swings.map((swing) => {
                  const band = byKey.get(JSON.stringify([club, swing]))?.band;
                  return band && <line key={swing} className="viz-wedge-iqr" x1={scale.x(band.p25)} x2={scale.x(band.p75)} y1="24" y2="24" />;
                })}
              </svg>
              {swings.map((swing, index) => {
                const key = JSON.stringify([club, swing]);
                const cell = byKey.get(key);
                const band = cell?.band;
                if (!band) return null;
                const x = scale.x(band.median);
                return <button key={swing} type="button" aria-pressed={active === cell}
                  aria-label={`${club}, ${swing}: ${yd(band.median)} yd median, ${cell.values.length} shots`}
                  className="viz-wedge-mark" data-below={mark++ % 2 === 1} style={{ left: `${x}%` }} onClick={() => setSelection(key)}>
                  <svg viewBox="-6 -6 12 12" aria-hidden="true"><SwingMark index={index} /></svg>
                  <span aria-hidden="true">{yd(band.median)}</span>
                </button>;
              })}
            </div>
          </div>;
        })}
        {measured > 0 && <div className="viz-wedge-axis"><YardAxis scale={scale} /></div>}
      </div>
      {active && <div className="viz-wedge-reading viz-distance-panel">
        <h3>{active.club} · {active.swing}</h3>
        {active.band && <><p className="viz-distance-value"><strong><RollingNumber value={active.band.median} format={yd} /></strong> yd median</p>
          <p>{iqr(active.band)} middle half</p></>}
        <p>{active.values.length}/{active.eligible} carry measurements recorded</p>
        {swings.filter((swing) => !byKey.get(JSON.stringify([active.club, swing]))?.band).map((swing) => <p key={swing}>{swing} not recorded</p>)}
      </div>}
    </div>}
    {unlabelledWedges > 0 && <p className="viz-legend">Unlabelled measurements · {unlabelledWedges}</p>}
    {clubs.length > 0 && <p className="viz-legend">Measured combinations · {measured} of {clubs.length * swings.length}</p>}
    <DataTable title="Wedge data" columns={["Club", "Swing", "Median (yd)", "Recorded", "Eligible"]}
      rows={cells.map(([key, { club, swing, band, values, eligible }]) => ({ key, cells: [club, swing, band ? yd(band.median) : "—", values.length, eligible] }))} />
  </Instrument>;
}
