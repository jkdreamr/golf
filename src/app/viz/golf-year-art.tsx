import type { CSSProperties, Ref } from "react";
import { monthAngle, months, roundBand, type YearMonth, type YearRecord } from "./golf-year-data";

const size = 540;
const bleed = 18;
const center = size / 2;
const turn = Math.PI * 2;
const scoreRings = [142, 154, 167, 180, 193, 206];
const scoreLabels = ["Unknown", "+18 and up", "+10–17", "+4–9", "0–3", "Under par"];
const practiceRing = 119;
const eventRing = 222;
const polar = (angle: number, radius: number) => [center + Math.sin(angle) * radius, center - Math.cos(angle) * radius];
const arc = (from: number, to: number, radius: number) =>
  `M${polar(from, radius)}A${radius},${radius} 0 0 1 ${polar(to, radius)}`;
const sector = (from: number, to: number) =>
  `${arc(from, to, 253)}L${polar(to, 101)}A101,101 0 0 0 ${polar(from, 101)}Z`;

function Mark({ record }: { record: YearRecord }) {
  const band = record.kind === "round" ? roundBand(record.toPar) : null;
  const radius = band !== null ? scoreRings[band] : record.kind === "practice" ? practiceRing : eventRing;
  const [x, y] = polar(record.angle, radius);
  const style = { "--year-delay": `${Math.round(record.angle / turn * 670)}ms` } as CSSProperties;
  if (record.kind === "round") return <circle className="viz-year-mark viz-year-round" data-band={band} style={style} cx={x} cy={y} r={band === 0 ? 3.4 : 4} />;
  if (record.kind === "practice") return <circle className="viz-year-mark viz-year-practice" style={style} cx={x} cy={y} r="3" />;
  return <path className="viz-year-mark viz-year-event" style={style} d={`M${x},${y - 4.5}l4.5,4.5 -4.5,4.5 -4.5,-4.5Z`} />;
}

export function YearDial({ year, rows, month, select, reveal, svgRef }: {
  year: number; rows: YearMonth[]; month: number | null; select: (month: number) => void; reveal: boolean; svgRef: Ref<SVGSVGElement>;
}) {
  const maxActivity = Math.max(1, ...rows.map(({ records }) => records.length));
  const hasUnknown = rows.some(({ records }) => records.some((record) => record.kind === "round" && roundBand(record.toPar) === 0));
  return <svg ref={svgRef} className="viz-year-dial" viewBox={`${-bleed} ${-bleed} ${size + 2 * bleed} ${size + 2 * bleed}`}
    role="group" aria-label={`Golf activity in ${year} by month`} data-reveal={reveal}>
    <g aria-hidden="true">
      <circle className="viz-year-face" cx={center} cy={center} r="229" />
      {[101, practiceRing, ...scoreRings, eventRing, 229].map((r) => <circle className="viz-year-ring" key={r}
        cx={center} cy={center} r={r} data-baseline={r === scoreRings[0]} />)}
      {Array.from({ length: 72 }, (_, i) => {
        const angle = i * turn / 72;
        return <path className="viz-year-graduation" key={i} d={`M${polar(angle, 229)}L${polar(angle, 232)}`} />;
      })}
      {rows.map((_, i) => {
        const angle = monthAngle(year, i);
        return <path className="viz-year-spoke" key={i} d={`M${polar(angle, 101)}L${polar(angle, 232)}`} />;
      })}
    </g>
    {rows.map((row, i) => {
      const from = monthAngle(year, i), to = monthAngle(year, i + 1);
      const [x, y] = polar((from + to) / 2, 263);
      return <g key={i} data-current={month === i} data-muted={month !== null && month !== i}
        role="button" aria-label={months[i]} aria-description={`${row.records.length} activities`} aria-pressed={month === i} tabIndex={0}
        onClick={() => select(i)} onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          select(i);
        }}>
        <path className="viz-year-sector" d={sector(from + .008, to - .008)} data-no-export="" />
        {row.records.length > 0 && <path className="viz-year-activity-arc" d={arc(from + .028, to - .028, 236)}
          style={{ strokeWidth: 5 * row.records.length / maxActivity }} />}
        <path className="viz-year-month-rule" d={arc(from + .028, to - .028, 242)} data-no-export="" />
        <g className="viz-year-month-ink" aria-hidden="true">
          {row.records.map((record) => <Mark key={`${record.kind}-${record.id}`} record={record} />)}
          <text className="viz-year-month-label" x={x} y={y} textAnchor="middle" dominantBaseline="central">{months[i].slice(0, 3)}</text>
        </g>
      </g>;
    })}
    <g className="viz-year-radial-key" role="img" aria-label={`Score to par rings from inside out: ${hasUnknown ? "unknown, " : ""}18 over or more, 10 to 17 over, 4 to 9 over, even to 3 over, under par`}>
      {scoreRings.map((radius, i) => (i > 0 || hasUnknown) && <text key={radius} x={center + 5} y={center - radius}
        dominantBaseline="central">{scoreLabels[i]}</text>)}
    </g>
  </svg>;
}

export type YearHighlight = { label: string; value: string };

export async function saveYearCard(svg: SVGSVGElement, year: number, totals: { rounds: number; practice: number }, highlights: YearHighlight[]) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const originals = svg.querySelectorAll("path, circle, text");
  clone.querySelectorAll("path, circle, text").forEach((node, i) => {
    if (node.hasAttribute("data-no-export")) { node.remove(); return; }
    const style = getComputedStyle(originals[i]);
    node.removeAttribute("style");
    for (const property of ["fill", "fill-opacity", "stroke", "stroke-opacity", "stroke-width", "stroke-dasharray", "stroke-linecap", "paint-order", "font-size", "font-family", "font-weight"]) {
      node.setAttribute(property, style.getPropertyValue(property));
    }
    if (node.classList.contains("viz-year-month-label")) {
      node.setAttribute("fill", getComputedStyle(svg).getPropertyValue("--ink-secondary").trim());
      node.setAttribute("font-weight", "500");
    }
  });
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(size));
  clone.setAttribute("height", String(size));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Dial image unavailable"));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1330;
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("Canvas unavailable");
    const theme = getComputedStyle(svg);
    const token = (name: string) => theme.getPropertyValue(name).trim();
    pen.fillStyle = token("--surface");
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = token("--ink");
    pen.font = "650 41px system-ui";
    pen.fillText("Golf year", 68, 108);
    pen.textAlign = "right";
    pen.font = "650 32px system-ui";
    pen.fillText("Pin.", 1012, 108);
    pen.drawImage(image, 92, 135, 896, 896);
    pen.textAlign = "center";
    pen.font = "650 122px system-ui";
    pen.fillText(String(year), 540, 598);
    pen.fillStyle = token("--ink-secondary");
    pen.font = "600 26px system-ui";
    pen.fillText(`${totals.rounds} rounds  ·  ${totals.practice} sessions`, 540, 645);
    pen.font = "22px system-ui";
    pen.fillText("● Rounds     ○ Practice     ◆ Lessons & equipment", 540, 1034);
    pen.textAlign = "left";
    highlights.forEach(({ label, value }, index) => {
      const y = 1090 + index * 76;
      pen.fillStyle = token("--line");
      pen.fillRect(68, y - 38, 944, 1);
      pen.fillStyle = token("--ink-secondary");
      pen.font = "26px system-ui";
      pen.fillText(label, 68, y);
      pen.fillStyle = token("--ink");
      pen.font = "600 27px system-ui";
      pen.fillText(value, 320, y, 692);
    });
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("PNG unavailable")), "image/png"));
    const output = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = output;
    link.download = `pin-golf-year-${year}.png`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(output), 30_000);
  } finally {
    URL.revokeObjectURL(url);
  }
}
