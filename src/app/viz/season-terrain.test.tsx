import { fireEvent, render, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SeasonTerrain } from "./season-terrain";

const props = { unit: "number", activeIndex: 0, target: null, onActiveIndexChange: () => {} } as const;

describe("Season terrain", () => {
  it("keeps empty series free of a plot and a reading", () => {
    const view = render(<SeasonTerrain {...props} points={[]} />);
    expect(view.getByText("No recorded rounds.")).toBeVisible();
    expect(view.queryByRole("slider")).not.toBeInTheDocument();
  });

  it("identifies the per-18 basis of a normalized nine-hole score", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    try {
      const view = render(<SeasonTerrain {...props} displayScale={18} toPar basis="To par per 18" points={[
        { id: "nine", timestamp: 0, label: "Jan 1", detail: "Juniper Ridge", value: 6 / 9, recorded: 9 }
      ]} />);
      const detail = within(view.getByRole("complementary", { name: "Terrain detail" }));
      expect(detail.getByText("To par per 18")).toBeVisible();
      expect(view.getByRole("slider")).toHaveAttribute("aria-valuetext", "Jan 1: +12.00 to par per 18");
      fireEvent.click(view.getByRole("button", { name: "Round data" }));
      expect(view.getByRole("table", { name: "To par per 18" })).toHaveTextContent("+12.00");
      view.unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shows a single selected round without inventing an average when its count is missing", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    try {
      const view = render(<SeasonTerrain {...props} points={[
        { id: "round", timestamp: 0, label: "Jan 1", detail: "Juniper Ridge", value: 0, recorded: 0 }
      ]} toPar />);
      const detail = within(view.getByRole("complementary", { name: "Terrain detail" }));
      expect(detail.getByText("Juniper Ridge · Jan 1")).toBeVisible();
      expect(detail.getAllByText("—")).toHaveLength(2);
      expect(view.getByRole("slider")).toHaveAttribute("max", "0");
      expect(view.getByRole("slider")).toHaveValue("0");
      expect(view.getByRole("slider")).toBeDisabled();
      expect(view.container.querySelector(".viz-terrain-cursor")).toBeNull();
      expect(view.container.querySelector(".viz-terrain-surface")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
