import { fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_ROUNDS } from "../../data/demo";
import { PuttingProfile } from "./putting";
import { coursePuttingBuckets, puttingCurve } from "./putting-data";

const sample = DEMO_ROUNDS[0];
const field = sample.templateFields[0];
const roundWith = (observations: { feet: number; putts: number | null }[]) => ({
  ...sample,
  holes: observations.map(({ feet, putts }, i) => ({
    ...sample.holes[0], number: i + 1, played: true, putts, customValues: { [field.id]: feet }
  }))
});

describe("Putting profile", () => {
  beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: true })));
  afterEach(() => vi.unstubAllGlobals());

  it("uses full cubic tangents through observations and stays flat across equal rates", () => {
    expect(puttingCurve([[0, 0], [3, 3], [6, 3], [9, 0]])).toBe("M0,0C1,1 2,3 3,3C4,3 5,3 6,3C7,3 8,1 9,0");
    expect(puttingCurve([])).toBe("");
    expect(puttingCurve([[3, 2]])).toBe("M3,2");
  });

  it("uses finite band middles and the recorded mean of the open band", () => {
    const buckets = coursePuttingBuckets([roundWith([
      { feet: 7, putts: 1 }, { feet: 22, putts: 3 }, { feet: 36, putts: 4 },
      { feet: 50, putts: 0 }, { feet: 60, putts: null }
    ])]);
    expect(buckets).toMatchObject([
      { feet: 8, label: "Over 6 to 10 ft", recorded: 1, hits: 1, threePutts: 0 },
      { feet: 29, label: "Over 20 ft", recorded: 2, eligible: 3, hits: 0, threePutts: 2 }
    ]);
  });

  it("reads recorded zero but does not substitute it for an unknown band", () => {
    const view = render(<PuttingProfile rounds={[roundWith([{ feet: 4, putts: 2 }, { feet: 24, putts: null }])]} sessions={[]} />);
    const profile = within(view.getByRole("region", { name: "Putting profile" }));
    fireEvent.click(profile.getByRole("button", { name: "On course" }));
    expect(profile.getByText(/0 of 1 holed · 1\/1 outcomes recorded/)).toBeVisible();
    expect(profile.getByText(/0% 3\+ putts/)).toBeVisible();
    const range = profile.getByRole("slider", { name: "Distance" });
    fireEvent.change(range, { target: { value: "1" } });
    expect(range).toHaveAttribute("aria-valuetext", "Over 20 ft");
    expect(profile.getByText("0/1 outcomes recorded")).toBeVisible();
    expect(profile.queryByText(/3\+ putts/)).not.toBeInTheDocument();
    view.unmount();
  });

  it("uses separate Wilson bars and visible names for sparsely measured distances", () => {
    const view = render(<PuttingProfile rounds={[roundWith([{ feet: 2, putts: 1 }, { feet: 10, putts: 2 }])]} sessions={[]} />);
    const profile = within(view.getByRole("region", { name: "Putting profile" }));
    fireEvent.click(profile.getByRole("button", { name: "On course" }));
    const plot = profile.getByTestId("putting-plot");
    expect(plot.querySelectorAll(".viz-putting-point")).toHaveLength(2);
    expect(plot.querySelectorAll(".viz-putting-interval")).toHaveLength(2);
    expect(plot.querySelector(".viz-putting-curve, .viz-putting-band")).toBeNull();
    expect(plot.querySelectorAll(".viz-putting-interval[data-current]")).toHaveLength(1);
    expect(profile.getByRole("button", { name: /≤3 ft.*n 1.*100%/ })).toBeVisible();
    expect(profile.getByRole("button", { name: /6–10 ft.*n 1.*0%/ })).toBeVisible();
    view.unmount();
  });

  it("offers both sources without a rate or scrubber when nothing is measured", () => {
    const view = render(<PuttingProfile rounds={[]} sessions={[]} />);
    const profile = within(view.getByRole("region", { name: "Putting profile" }));
    expect(profile.getByText("No putting ladders")).toBeVisible();
    fireEvent.click(profile.getByRole("button", { name: "On course" }));
    expect(profile.getByText("No first-putt distances")).toBeVisible();
    expect(profile.queryByRole("slider")).not.toBeInTheDocument();
    view.unmount();
  });
});
