export function datePositions(dates: number[]) {
  if (dates.length < 2) return dates.map(() => .5);
  const first = dates[0], last = dates[dates.length - 1];
  const span = last - first;
  if (span === 0) return dates.map((_, index) => index / (dates.length - 1));
  const positions = dates.map(date => (date - first) / span);
  for (let start = 0; start < dates.length;) {
    let end = start + 1;
    while (dates[end] === dates[start]) end++;
    if (end - start > 1) {
      const center = positions[start];
      const before = start === 0 ? Infinity : (dates[start] - dates[start - 1]) / span;
      const after = end === dates.length ? Infinity : (dates[end] - dates[start]) / span;
      const offset = Math.min(before, after) / 4;
      const left = start === 0 ? center : center - offset;
      const right = end === dates.length ? center : center + offset;
      for (let i = start; i < end; i++) positions[i] = left + (right - left) * (i - start) / (end - start - 1);
    }
    start = end;
  }
  return positions;
}

export function monotoneCurve(values: number[], positions = values.map((_, index) => index)) {
  const widths = positions.slice(1).map((position, index) => position - positions[index]);
  const slopes = widths.map((width, index) => width === 0 ? 0 : (values[index + 1] - values[index]) / width);
  const tangents = values.map((_, index) => {
    const before = slopes[index - 1];
    const after = slopes[index];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after <= 0 ? 0 : (before + after) / 2;
  });
  for (const [index, slope] of slopes.entries()) {
    if (slope === 0) {
      tangents[index] = tangents[index + 1] = 0;
      continue;
    }
    const magnitude = Math.hypot(tangents[index] / slope, tangents[index + 1] / slope);
    if (magnitude > 3) {
      tangents[index] *= 3 / magnitude;
      tangents[index + 1] *= 3 / magnitude;
    }
  }
  const smoothing = values.length < 8 ? .25 : 1;
  const segments = widths.map((width, index) => {
    const start = values[index], end = values[index + 1];
    const straight = (end - start) * (1 - smoothing);
    return {
      start, end,
      first: start + (straight + tangents[index] * width * smoothing) / 3,
      second: end - (straight + tangents[index + 1] * width * smoothing) / 3
    };
  });
  return {
    path(x: (position: number) => number, y: (value: number) => number) {
      return values.length ? `M${x(positions[0])},${y(values[0])}` + segments.map(({ first, second, end }, i) =>
        `C${x(positions[i] + widths[i] / 3)},${y(first)} ${x(positions[i] + 2 * widths[i] / 3)},${y(second)} ${x(positions[i + 1])},${y(end)}`
      ).join("") : "";
    },
    valueAt(position: number) {
      if (position <= 0 || segments.length === 0) return values[0];
      if (position >= segments.length) return values.at(-1)!;
      const index = Math.floor(position);
      const t = position - index;
      const u = 1 - t;
      const { start, first, second, end } = segments[index];
      return u ** 3 * start + 3 * u ** 2 * t * first + 3 * u * t ** 2 * second + t ** 3 * end;
    }
  };
}

export function trendDirection(first: number | undefined, last: number | undefined, lowerIsBetter?: boolean) {
  if (first === undefined || last === undefined || lowerIsBetter === undefined || first === last) return undefined;
  return (last < first) === lowerIsBetter ? "better" : "worse";
}
