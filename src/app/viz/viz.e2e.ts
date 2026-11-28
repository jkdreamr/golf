import { expect, test } from "@playwright/test";

test("the gallery links measured rounds, signature holes, and course visits", async ({ page, context, hasTouch }, info) => {
  if (info.project.metadata.standalone) {
    await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  }
  await page.goto("/viz");
  await expect(page.getByRole("heading", { name: "Yardage book" })).toBeVisible();
  const capture = async (name: string) => {
    if (info.project.metadata.screenshots) {
      await page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled", scale: "css" });
    }
  };
  const chart = page.getByRole("slider", { name: "Select round on chart" });
  await expect(chart).toHaveAttribute("aria-valuemax", "39");
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-valuenow", "0");
  await chart.press("ArrowRight");
  await expect(chart).toHaveAttribute("aria-valuenow", "1");
  const plot = chart.locator("svg");
  if (hasTouch) await plot.tap({ position: { x: 24, y: 85 } });
  else await plot.click({ position: { x: 24, y: 85 } });
  await expect(chart).toHaveAttribute("aria-valuenow", "39");
  await chart.press("End");
  await capture("season-terrain");
  const roundData = page.getByRole("button", { name: "Round data" });
  await roundData.click();
  await expect(roundData).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(41);
  await roundData.click();
  await page.getByRole("button", { name: "See round signature" }).click();
  const signature = page.getByRole("slider", { name: "Select signature hole" });
  await signature.press("Home");
  await expect(signature).toHaveAttribute("aria-valuenow", "1");
  await signature.press("ArrowRight");
  await expect(signature).toHaveAttribute("aria-valuenow", "2");
  await expect(signature).toHaveAttribute("aria-valuetext", /^Hole 2:/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture("round-signature");
  await page.getByRole("button", { name: "Signature data" }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(19);
  await page.getByRole("button", { name: "Course memory", exact: true }).click();
  await capture("course-memory");
  const hole = page.getByRole("slider", { name: "Select course hole" });
  await hole.press("Home");
  await hole.press("ArrowRight");
  await hole.press("ArrowRight");
  await expect(hole).toHaveAttribute("aria-valuenow", "3");
  await expect(page.getByText(/Hole 3 · Average to par/)).toBeVisible();
  await page.getByRole("button", { name: "Hole data" }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(19);
  await page.getByLabel("Course and layout").selectOption("1");
  await expect(page.getByRole("table")).toHaveCount(0);
});
