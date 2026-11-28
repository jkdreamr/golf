import { render, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SeasonTerrain } from "./season-terrain";

const props = { unit: "number", activeIndex: 0, target: null, onActiveIndexChange: () => {} } as const;

describe("Season terrain", () => {
  it("keeps empty series free of a plot and a reading", () => {
    const view = render(<SeasonTerrain {...props} points={[]} />);
    expect(view.getByText("No recorded rounds.")).toBeVisible();
    expect(view.queryByRole("slider")).not.toBeInTheDocument();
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
      expect(view.container.querySelector(".viz-terrain-surface")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
