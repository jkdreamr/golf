import type { PracticeSession, Round } from "../../domain/types";

export function FocusPage(_props: { rounds: Round[]; sessions: PracticeSession[] }) {
  return <div className="page-content"><div className="page-heading"><h1>Focus</h1></div></div>;
}
