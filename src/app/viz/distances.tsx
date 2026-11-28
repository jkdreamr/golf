import { useMemo, useState } from "react";
import type { PracticeSession } from "../../domain/types";
import { practiceResults } from "../../stats/explorer";
import { formatNumber } from "../common";
import { DataTable, Instrument, Selector } from "./instrument";
import { percentiles } from "./instrument-data";

const yd = (value: number) => formatNumber(value, 1);

export function DistanceAtlas({ sessions }: { sessions: PracticeSession[] }) {
  const [club, setClub] = useState("");
  const [compare, setCompare] = useState("");
  const rows = useMemo(() => [...practiceResults(sessions).distances.values()].flatMap(({ label, values, eligible }) => {
    if (!label.endsWith(" · Carry")) return [];
    const band = percentiles(values);
    return [{ club: label.slice(0, -8), band, n: values.length, eligible }];
  }).sort((a, b) => (b.band?.median ?? -1) - (a.band?.median ?? -1)), [sessions]);
  const measured = rows.flatMap((row) => row.band ? [{ ...row, band: row.band }] : []);
  const current = measured.find((row) => row.club === club) ?? measured[0];
  const peers = measured.filter((row) => row.club !== current?.club);
  const peer = peers.find((row) => row.club === compare);
  const selected = current ? peer ? [current, peer] : [current] : [];
  const minimum = Math.floor(Math.min(...measured.map(({ band }) => band.p10)) / 10) * 10;
  const maximum = Math.ceil(Math.max(...measured.map(({ band }) => band.p90)) / 10) * 10;
  const x = (yards: number) => maximum > minimum ? 30 + (yards - minimum) / (maximum - minimum) * 310 : 185;
  const overlap = current && peer ? Math.min(current.band.p75, peer.band.p75) - Math.max(current.band.p25, peer.band.p25) : null;
  return <Instrument title="Distance atlas" takeaway={current
    ? `${current.club} carries ${yd(current.band.median)} yd at the median · ${current.n} of ${current.eligible} shots measured`
    : "Record club carry in a completed gapping session."}>
    {current && <>
      <div className="viz-instrument-controls">
        <Selector label="Club" value={current.club} onChange={setClub} options={measured.map(({ club }) => [club, club])} />
        {peers.length > 0 && <Selector label="Compare with" value={peer?.club ?? ""} onChange={setCompare} options={[["", "No comparison"], ...peers.map(({ club }): [string, string] => [club, club])]} />}
      </div>
      <div className="viz-plot viz-plot--bands">
        <svg viewBox={`0 0 370 ${selected.length * 49 + 27}`} aria-hidden="true">
          {selected.map(({ club, band, n }, i) => {
            const y = i * 49 + 30;
            return <g key={club}>
              <text x="30" y={y - 13}>{club} · {n} shots</text>
              <line className="viz-band-rail" x1="30" x2="340" y1={y} y2={y} />
              <line className="viz-whisker" x1={x(band.p10)} x2={x(band.p90)} y1={y} y2={y} />
              <line className="viz-band-mark" x1={x(band.p25)} x2={x(band.p75)} y1={y} y2={y} />
              <path className="viz-trace" d={`M${x(band.median)} ${y - 9}v18`} />
            </g>;
          })}
          <text x={maximum > minimum ? 30 : 185} y={selected.length * 49 + 11} textAnchor={maximum > minimum ? "start" : "middle"}>{minimum} yd</text>
          {maximum > minimum && <text x="340" textAnchor="end" y={selected.length * 49 + 11}>{maximum} yd</text>}
        </svg>
      </div>
      {peer && overlap !== null && <p className="viz-readout">{yd(Math.abs(current.band.median - peer.band.median))} yd between medians · {overlap > 0 ? `${yd(overlap)} yd middle-half overlap` : overlap === 0 ? "Middle halves meet" : `${yd(-overlap)} yd between middle halves`}</p>}
      <p className="viz-legend">Thin line: 10th–90th percentile · Thick line: middle half · Tick: median. A single shot is a mark, not a spread.</p>
    </>}
    <DataTable title="Carry data" columns={["Club", "10th (yd)", "25th", "Median", "75th", "90th", "Recorded", "Eligible"]}
      rows={rows.map(({ club, band, n, eligible }) => ({ key: club, cells: [club, ...(band ? Object.values(band).map(yd) : Array<string>(5).fill("—")), n, eligible] }))} />
  </Instrument>;
}

export function WedgeMatrix({ sessions }: { sessions: PracticeSession[] }) {
  const [selection, setSelection] = useState("");
  const { wedges, unlabelledWedges } = useMemo(() => practiceResults(sessions), [sessions]);
  const cells = [...wedges];
  const clubs = [...new Set(cells.map(([, { club }]) => club))];
  const swings = [...new Set(cells.map(([, { swing }]) => swing))];
  const active = wedges.get(selection);
  const measured = cells.filter(([, { values }]) => values.length).length;
  return <Instrument title="Wedge matrix" takeaway={clubs.length
    ? `${measured} of ${clubs.length * swings.length} club and swing combinations measured`
    : "Log wedge carry with a club and swing length to fill the matrix."}>
    {swings.length > 0 && <div className="viz-matrix">
      <table>
        <thead><tr><th scope="col">Club</th>{swings.map((swing) => <th scope="col" key={swing}>{swing}</th>)}</tr></thead>
        <tbody>{clubs.map((club) => <tr key={club}><th scope="row">{club}</th>{swings.map((swing) => {
          const key = JSON.stringify([club, swing]);
          const cell = wedges.get(key);
          const median = cell && percentiles(cell.values)?.median;
          return <td key={swing}>{cell ? <button type="button" aria-pressed={selection === key} data-measured={median !== undefined}
            aria-label={`${club}, ${swing}: ${median === undefined ? "—" : yd(median)} ${cell.values.length} shots`}
            onClick={() => setSelection(key)}>{median === undefined ? "—" : yd(median)}<small>{cell.values.length} shots</small></button> : <span aria-label="Not recorded">—</span>}</td>;
        })}</tr>)}</tbody>
      </table>
    </div>}
    {active && <p className="viz-readout">{active.club} · {active.swing} · {active.values.length}/{active.eligible} carry measurements recorded</p>}
    {(cells.length > 0 || unlabelledWedges > 0) && <p className="viz-legend">{cells.length > 0 && "Cells show median carry in yards. Coverage uses the clubs and swings you’ve logged."}{unlabelledWedges > 0 && ` ${unlabelledWedges} older measurements have no club.`}</p>}
    <DataTable title="Wedge data" columns={["Club", "Swing", "Median (yd)", "Recorded", "Eligible"]}
      rows={cells.map(([key, { club, swing, values, eligible }]) => ({ key, cells: [club, swing, values.length ? yd(percentiles(values)!.median) : "—", values.length, eligible] }))} />
  </Instrument>;
}
