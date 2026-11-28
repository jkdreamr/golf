import { useState } from "react";
import type { Round } from "../../domain/types";
import { Chart, weightedAverage } from "../ui/chart";
import { byRoundDate, chartDatum, scoringPoint, scoringToPar, type ChartPoint } from "./chart-data";

export function SampleChart({ rounds }: { rounds: Round[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const toPar = scoringToPar(rounds);
  const points = [...rounds].sort(byRoundDate).map((round) => ({ round, ...scoringPoint(round, toPar) }))
    .filter((point): point is ChartPoint => point.value !== null);
  return <Chart points={points.map(chartDatum)} unit="number" target={null} displayScale={18} toPar={toPar} lowerIsBetter aggregate={index === null ? weightedAverage(points) : undefined} basis={toPar ? "To par per 18" : "Strokes per 18"} activeIndex={Math.min(index ?? points.length - 1, points.length - 1)} onActiveIndexChange={setIndex} />;
}
