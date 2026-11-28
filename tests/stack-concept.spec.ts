import { expect, test } from "@playwright/test";
import { resolve } from "node:path";

test.beforeEach(async ({ page }) => {
  await page.route("**/stack-concept/*", (route) => {
    const file = new URL(route.request().url()).pathname.split("/").at(-1);
    if (!file || !["index.html", "stack.css", "stack.js"].includes(file)) {
      return route.abort();
    }
    return route.fulfill({ path: resolve("docs/v3/concepts/c3-cards", file) });
  });
  await page.goto("/stack-concept/index.html");
});

test("records, undoes, persists and advances a hole", async ({ page }) => {
  await page.getByRole("button", { name: "Start Round" }).click();
  await expect(page.getByRole("button", { name: "Save Hole" })).toBeDisabled();
  await page.getByRole("button", { name: "Add Stroke" }).click();
  await page.getByRole("button", { name: "Add Stroke" }).click();
  await page.getByRole("button", { name: "Add Stroke" }).click();
  await expect(page.locator("#active-card")).toHaveAttribute("data-tone", "birdie");
  await page.getByRole("button", { name: "Add Putt" }).click();
  await page.getByRole("button", { name: "Hit", exact: true }).click();
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Yes", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await page.getByRole("button", { name: "Resume Round" }).click();
  await expect(page.getByRole("group", { name: "Strokes: 3" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Putts: 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hit", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Save Hole" }).click();
  await expect(page.getByText("1 of 18 Saved")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("group", { name: "Strokes: 3" })).toBeVisible();
  await page.getByRole("button", { name: "Save Hole" }).click();
  await page.getByRole("button", { name: "Next Hole" }).click();
  await expect(page.getByRole("heading", { name: "Hole 2" })).toBeVisible();
  await page.getByRole("button", { name: "Open Scorecard" }).click();
  await expect(page.locator("#round-total")).toHaveText("3");
  await page.getByRole("button", { name: "Resume Round" }).click();
  await page.getByRole("button", { name: "Add Stroke" }).click();
  await page.getByRole("button", { name: "Save Hole" }).click();
  await expect(page.getByText("2 of 18 Saved")).toBeVisible();
  await expect(page.locator("#receipt-leaves .receipt-leaf")).toHaveCount(1);
});

test("browses the complete sample by keyboard with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Open Scorecard" }).click();
  await expect(page.locator("#round-total")).toHaveText("74");
  const range = page.getByRole("slider", { name: "Browse Holes" });
  await range.focus();
  await range.press("End");
  await expect(range).toHaveValue("18");
  await expect(page.locator("#running-total")).toHaveText("74");
  await expect(range).toHaveAttribute("aria-valuetext", "Hole 18, 5 Strokes, Bogey");
  await page.getByRole("button", { name: "Previous Hole" }).click();
  await expect(range).toHaveValue("17");
  await expect(page.locator("#running-total")).toHaveText("69");
  await page.getByRole("button", { name: "Back to Play" }).click();
  await expect(page.getByRole("button", { name: "Start Round" })).toBeVisible();
});

test("switches the whole scorecard surface by score type in dark appearance", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Start Round" }).click();
  const card = page.locator("#active-card");
  const colors = new Set<string>();
  for (const scoreType of ["eagle", "eagle", "birdie", "even", "bogey", "double"]) {
    await page.getByRole("button", { name: "Add Stroke" }).click();
    await expect(card).toHaveAttribute("data-tone", scoreType);
    colors.add(await card.evaluate((el) => getComputedStyle(el).backgroundColor));
  }
  expect(colors.size).toBe(5);
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.locator("#green")).toHaveAttribute("data-selected", "");
  await page.getByRole("button", { name: "No", exact: true }).click();
  await expect(page.locator("#green")).toHaveAttribute("style", "--segment: 1;");
});
