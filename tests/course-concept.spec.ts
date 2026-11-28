import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const url = "http://pin-course.test/";
const html = new URL("../docs/v3/concepts/c2-course/index.html", import.meta.url);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const body = await readFile(html, "utf8");
  await page.route(url, (route) => route.fulfill({ body, contentType: "text/html" }));
  await page.goto(url);
});

test("records strokes, corrects and undoes, and resumes a pending hole", async ({ page, context }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const strokes = page.locator("#count");
  await context.setOffline(true);
  await button("Start Round").click();
  await expect(button("Finish Hole")).toBeDisabled();
  await button("Left Rough").click();
  await expect(strokes).toHaveText("1");
  await expect(page.getByText("Stroke", { exact: true })).toBeVisible();
  await button("Fairway").click();
  await expect(button("Left Rough")).toHaveAttribute("aria-pressed", "false");
  await button("Hit Green in regulation").click();
  await button("2 putts").click();
  await expect(strokes).toHaveText("4");
  await button("Add a stroke").click();
  await expect(strokes).toHaveText("5");
  await button("Undo last change").click();
  await expect(strokes).toHaveText("4");
  await button("Finish Hole").click();
  await expect(page.getByRole("heading", { name: "Par", exact: true })).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await button("Resume Round").click();
  await button("Undo last change").click();
  await expect(strokes).toHaveText("4");
  await button("Finish Hole").click();
  await button("Next Hole").click();
  await expect(page.getByRole("heading", { name: "Hole 2" })).toBeFocused();
  await expect(strokes).toHaveText("0");
  await expect(page.locator(".flight-snapshot")).toHaveCount(0);
});

test("closes all eighteen holes and shows a retrievable result", async ({ page }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Start Round").click();
  for (let i = 1; i <= 18; i++) {
    await expect(page.getByRole("heading", { name: "Hole " + i, exact: true })).toBeVisible();
    if ([3, 7, 12, 16].includes(i)) await expect(button("Fairway")).toBeHidden();
    await button("Hit Green in regulation").click();
    await button("2 putts").click();
    await button("Finish Hole").click();
    await button(i === 18 ? "View Round" : "Next Hole").click();
  }
  await expect(page.getByRole("heading", { name: "72 Strokes" })).toBeVisible();
  await expect(page.getByRole("cell")).toHaveCount(18);
  await expect(page.getByText("36", { exact: true })).toBeVisible();
  await button("Back to Play").click();
  await button("Last Round").click();
  await expect(page.getByRole("heading", { name: "72 Strokes" })).toBeVisible();
});
