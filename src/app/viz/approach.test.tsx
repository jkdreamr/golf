import { fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_ROUNDS } from "../../data/demo";
import { MissCompass } from "./approach";

const sample = DEMO_ROUNDS[0];
const miss = { ...sample.holes[0], played: true, greenInRegulation: false };

describe("Miss compass", () => {
  beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: true })));
  afterEach(() => vi.unstubAllGlobals());

  it("selects directions and keeps zero distinct from unknown", () => {
    const round = { ...sample, holes: [
      { ...miss, approachMiss: "right" as const },
      { ...miss, approachMiss: null },
      { ...miss, played: false, approachMiss: "left" as const },
      { ...miss, greenInRegulation: true, approachMiss: "long" as const }
    ] };
    const view = render(<MissCompass rounds={[round]} demo />);
    const compass = within(view.getByRole("region", { name: "Miss compass" }));
    expect(compass.getByRole("button", { name: "Right, 1 miss, 100%" })).toHaveAttribute("aria-pressed", "true");
    expect(compass.getByText("1 of 2 misses with direction")).toBeVisible();
    expect(compass.getByRole("link", { name: new RegExp(sample.courseName) })).toHaveAttribute("href", `#demo?round=${sample.id}`);
    const left = compass.getByRole("button", { name: "Left, 0 misses, 0%" });
    fireEvent.keyDown(left, { key: " " });
    expect(left).toHaveAttribute("aria-pressed", "true");
    expect(compass.getByText("Left · 0 of 1 misses")).toBeVisible();
    expect(compass.queryByRole("link")).not.toBeInTheDocument();
    view.unmount();
  });

  it.each([
    { rounds: [], coverage: "0 of 0 misses with direction" },
    { rounds: [{ ...sample, holes: [{ ...miss, approachMiss: null }] }], coverage: "0 of 1 misses with direction" }
  ])("renders no invented direction when coverage is empty ($coverage)", ({ rounds, coverage }) => {
    const view = render(<MissCompass rounds={rounds} />);
    const compass = within(view.getByRole("region", { name: "Miss compass" }));
    expect(compass.getByText("No directions recorded")).toBeVisible();
    expect(compass.getByText(coverage)).toBeVisible();
    expect(compass.queryByRole("button")).not.toBeInTheDocument();
    view.unmount();
  });
});
