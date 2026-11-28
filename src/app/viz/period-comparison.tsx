import { useState } from "react";
import { formatNumber } from "../common";
import { DataTable, Instrument } from "./instrument";

type Period = { date: string; reading: string; value: number; rounds: number; recorded: number };

export function PeriodComparison({ earlier, later, difference, unit }: { earlier: Period; later: Period; difference: number; unit: string }) {
  const [index, setIndex] = useState(1);
  const rows = [earlier, later];
  const delta = formatNumber(Math.abs(difference), 1);
  const selected = rows[index];
  const same = earlier.value === later.value;
  const left = same ? 49 : earlier.value < later.value ? 25 : 73;
  const right = same ? 49 : earlier.value < later.value ? 73 : 25;
  return <Instrument title="Before and after" takeaway={difference === 0 ? `No change in ${unit}`
    : `${delta} ${unit} ${difference < 0 ? "lower" : "higher"} in the later period`}>
    <div className="viz-plot viz-plot--comparison"><svg viewBox="0 0 300 99" aria-hidden="true">
      <path className="viz-band-rail" d="M40 16v65M260 16v65" />
      <path className="viz-trace" d={`M40 ${99 - left} L260 ${99 - right}`} />
      <circle className="viz-dot" data-current={index === 0} cx="40" cy={99 - left} r="5" />
      <circle className="viz-dot" data-current={index === 1} cx="260" cy={99 - right} r="5" />
    </svg></div>
    <div className="viz-period" role="group" aria-label="Comparison period">
      {rows.map(({ reading }, i) => <button type="button" key={i} aria-pressed={i === index} onClick={() => setIndex(i)}>
        <span>{i === 0 ? "Earlier" : "Later"}</span><strong>{reading}</strong>
      </button>)}
    </div>
    <p className="viz-legend">{selected.date} · {selected.rounds} rounds · {selected.recorded} recorded outcomes. Slope shows direction, not scale.</p>
    <DataTable title="Period data" columns={["Period", "Dates", "Average", "Rounds", "Outcomes"]}
      rows={rows.map(({ date, reading, rounds, recorded }, i) => ({ key: String(i), cells: [i === 0 ? "Earlier" : "Later", date, reading, rounds, recorded] }))} />
  </Instrument>;
}
