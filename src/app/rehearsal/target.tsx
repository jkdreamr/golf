import type { PracticeDrill } from "../../domain/types";
import { RecorderCourse, useRecorderPack } from "../play/recorder-course";
import { routeHref } from "../shell/router";
import "./rehearsal.css";

export function RehearsalContext({ drill }: { drill: PracticeDrill }) {
  const { rehearsal, rehearsalMapped, rehearsalHole, rehearsalGeneric, rehearsalDetail, rehearsalTee } = drill.settings;
  const pack = useRecorderPack(rehearsalMapped && typeof rehearsal === "string" && typeof rehearsalHole === "number" ? rehearsal : undefined);
  const map = pack?.holes.find(({ number }) => number === rehearsalHole);
  return <div className="rehearsal-context terrain-palette">
    {map && <RecorderCourse hole={{ number: map.number, par: map.par, yardage: map.length }} map={map} />}
    {rehearsalGeneric ? <p>Generic Range Targets</p> : <p><strong>Modeled Target.</strong> {rehearsalDetail}{rehearsalTee ? ` ${rehearsalTee} Tee.` : ""}</p>}
  </div>;
}

export function RehearsalSource({ drill }: { drill: PracticeDrill }) {
  const { rehearsal, rehearsalMapped, rehearsalRecord } = drill.settings;
  if (!rehearsal) return null;
  return <p className="rehearsal-source">
    {rehearsalMapped && typeof rehearsal === "string" && <a href={routeHref("yardage", { view: "rehearsal", course: rehearsal })}>Course Rehearsal</a>}
    {typeof rehearsalRecord === "string" && <a href={routeHref("history", { round: rehearsalRecord })}>Recorded Round</a>}
  </p>;
}
