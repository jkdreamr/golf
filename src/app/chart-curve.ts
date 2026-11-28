export function monotoneCurve(values: number[]) {
  const slopes = values.slice(1).map((value, index) => value - values[index]);
  const tangents = values.map((_, index) => {
    const before = slopes[index - 1];
    const after = slopes[index];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after <= 0 ? 0 : 2 * before * after / (before + after);
  });
  const smoothing = values.length < 8 ? .25 : 1;
  const blend = (slope: number, tangent: number) => slope + (tangent - slope) * smoothing;
  const segments = slopes.map((slope, index) => ({
    start: values[index],
    first: values[index] + blend(slope, tangents[index]) / 3,
    second: values[index + 1] - blend(slope, tangents[index + 1]) / 3,
    end: values[index + 1]
  }));
  return {
    path(x: (index: number) => number, y: (value: number) => number) {
      return values.length ? `M${x(0)},${y(values[0])}` + segments.map(({ first, second, end }, i) =>
        `C${x(i + 1 / 3)},${y(first)} ${x(i + 2 / 3)},${y(second)} ${x(i + 1)},${y(end)}`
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
