import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });

const routineRow = (page: Page, name: string) => page.getByRole("region", { name: "Drill library" }).getByRole("button", { name: new RegExp(`^${name}\\b`) });

async function library(page: Page) {
  await page.goto("/#home");
  await page.goto("/#practice");
  await expect(page.getByRole("heading", { name: "Practice", exact: true })).toBeVisible();
}

async function createCombine(page: Page) {
  await library(page);
  await page.getByRole("button", { name: /New routine/ }).first().click();
  const sheet = page.getByRole("dialog", { name: "Add a drill" });
  await sheet.getByRole("button", { name: /^Putting ladder/ }).click();
  await button(page, "Add drill").click();
  await page.getByRole("dialog", { name: "Add a drill" }).getByRole("button", { name: /^Lag putting/ }).click();
  await page.getByRole("button", { name: /^1\. Putting ladder/ }).click();
  for (const distance of ["9 ft", "12 ft"]) await button(page, `Remove ${distance}`).click();
  await button(page, "Decrease putts per distance").click();
  await button(page, "Decrease putts per distance").click();
  await button(page, "Decrease putts per distance").click();
  await expect(page.getByRole("group", { name: "Putts per distance" })).toContainText("2");
  await button(page, "Done").click();
  await page.getByRole("button", { name: /^2\. Lag putting/ }).click();
  await button(page, "Remove 30 ft").click();
  await button(page, "Remove 40 ft").click();
  for (let i = 0; i < 3; i++) await button(page, "Decrease putts per distance").click();
  await button(page, "Done").click();
  await page.getByLabel("Name").fill("Green combine");
  await button(page, "Save routine").click();
  await expect(page.getByRole("heading", { name: "Green combine" })).toBeVisible();
}

test("multi-drill routine progresses across drills, resumes from its snapshot and compares on repeat", async ({ page }) => {
  await createCombine(page);
  await page.getByRole("button", { name: /^(Start|Start again)$/ }).click();
  const runner = page.getByRole("dialog", { name: "Green combine" });
  await expect(runner.getByText("Drill 1 of 2 · Putting ladder")).toBeVisible();
  for (const result of ["Made", "Missed", "Made", "Made"]) await button(page, result).click();
  await expect(runner.getByText("Drill 2 of 2 · Lag putting")).toBeVisible();
  await button(page, "Pause practice").click();

  await page.reload();
  await page.getByRole("button", { name: /New routine/ }).first().waitFor();
  await page.getByRole("region", { name: "Drill library" }).getByRole("button", { name: /^Green combine/ }).click();
  await page.getByRole("button", { name: /^Edit$/ }).click();
  await page.getByLabel("Name").fill("Green combine v2");
  await page.getByRole("button", { name: /^2\. Lag putting/ }).click();
  await button(page, "Increase circle radius").click();
  await button(page, "Done").click();
  await button(page, "Save routine").click();

  await library(page);
  await page.getByRole("region", { name: "In progress" }).getByRole("button", { name: "Resume practice" }).click();
  await expect(runner.getByText("Drill 2 of 2 · Lag putting")).toBeVisible();
  await expect(button(page, "Inside 3 ft")).toBeVisible();
  await button(page, "Short").click();
  await button(page, "Inside 3 ft").click();
  const complete = page.getByRole("dialog", { name: "Practice complete" });
  await expect(complete).toBeVisible();
  await expect(complete.getByText(/^Routine complete/).first()).toBeVisible();
  await expect(complete.getByRole("region", { name: "Putting ladder" })).toContainText("3 of 4");
  await expect(complete.getByRole("region", { name: "Lag putting" })).toContainText("1 of 2");

  await button(page, "Repeat").click();
  for (const result of ["Made", "Made", "Made", "Made", "Inside 3 ft", "Holed"]) await button(page, result).click();
  await expect(complete.getByRole("region", { name: "Putting ladder" })).toContainText("Last time 3 of 4");
  await expect(complete.getByText("Best result for this protocol").first()).toBeVisible();
  await button(page, "Done").click();
});

test("batch entry, attempt editing and favorites persist", async ({ page }) => {
  await library(page);
  await routineRow(page, "Putting ladder").click();
  await button(page, "Add to favorites").click();
  await expect(button(page, "Remove from favorites")).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("listitem").first()).toContainText("Putting ladder");
  await routineRow(page, "Putting ladder").click();
  await expect(button(page, "Remove from favorites")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^(Start|Start again)$/ }).click();
  await button(page, "Enter set").click();
  await page.getByRole("dialog", { name: "Enter 3 ft as a set" }).getByRole("button", { name: "4", exact: true }).click();
  await button(page, "Save 5 attempts").click();
  await expect(page.getByRole("button", { name: "6 ft", exact: false }).first()).toHaveAttribute("aria-pressed", "true");
  await button(page, "Log").click();
  const log = page.getByRole("dialog", { name: "Attempts" });
  await expect(log.getByRole("button", { name: /^Edit attempt/ })).toHaveCount(5);
  await log.getByRole("button", { name: /^Edit attempt 1\b/ }).click();
  await log.getByRole("button", { name: "Missed", exact: true }).click();
  await log.getByRole("button", { name: "Save", exact: true }).click();
  await expect(log.getByRole("button", { name: /^Edit attempt 1\b.*3 ft · missed/ })).toBeVisible();
  await log.getByRole("button", { name: /^Edit attempt 5\b/ }).click();
  await log.getByRole("button", { name: "Delete" }).click();
  await log.getByRole("button", { name: "Confirm delete" }).click();
  await expect(log.getByRole("button", { name: /^Edit attempt/ })).toHaveCount(4);
  await button(page, "Close dialog").click();
  await button(page, "Finish").click();
  await expect(page.getByRole("region", { name: "Putting ladder" })).toContainText("3 of 4");
  await button(page, "Done").click();
});

test("wedge calibration fills a club and swing matrix; gapping keeps carry and total apart", async ({ page }) => {
  await library(page);
  await routineRow(page, "Wedge distance matrix").click();
  await page.getByRole("button", { name: /^(Start|Start again)$/ }).click();
  await page.getByRole("button", { name: /^SW Full,/ }).click();
  for (const carry of ["84", "88"]) {
    for (const digit of carry) await button(page, digit).click();
    await button(page, "Save").click();
  }
  await expect(page.getByRole("button", { name: /^SW Full, average 86 yards, shots 2\/3/ })).toBeVisible();
  await button(page, "Pause practice").click();

  await library(page);
  await routineRow(page, "Club gapping").click();
  await page.getByRole("button", { name: /^(Start|Start again)$/ }).click();
  for (const digit of "150") await button(page, digit).click();
  await button(page, "Next").click();
  for (const digit of "140") await button(page, digit).click();
  await expect(page.getByRole("alert")).toContainText("Total can't be shorter than carry");
  await expect(button(page, "Save")).toBeDisabled();
  await button(page, "Delete digit").click();
  await button(page, "Delete digit").click();
  await button(page, "Delete digit").click();
  for (const digit of "162") await button(page, digit).click();
  await button(page, "Save").click();
  await expect(page.getByText("Driver · shot 2 of 3 · median 150")).toBeVisible();
  await button(page, "Finish").click();
  const gapping = page.getByRole("region", { name: "Club gapping" });
  await expect(gapping.getByRole("row", { name: /Driver/ })).toContainText("150");
  await expect(gapping.getByRole("row", { name: /Driver/ })).toContainText("162");
  await button(page, "Done").click();
});

test("approach targets survive a reload and desktop shortcuts record and undo", async ({ page }) => {
  await library(page);
  await routineRow(page, "Random approach challenge").click();
  await page.getByRole("button", { name: /^(Start|Start again)$/ }).click();
  const target = page.locator(".ps-target strong");
  const first = await target.textContent();
  expect(first).toMatch(/^\d+ yd$/);
  await button(page, "Short right").click();
  await expect(page.getByText("Shot 2 of 10")).toBeVisible();
  const second = await target.textContent();
  await page.reload();
  await expect(page.getByRole("region", { name: "In progress" }).getByRole("heading", { name: "Random approach challenge" })).toBeVisible();
  await page.getByRole("region", { name: "In progress" }).getByRole("button", { name: "Resume practice" }).click();
  await expect(target).toHaveText(second!);
  await expect(page.getByText("Shot 2 of 10")).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) >= 1000) {
    const runner = page.getByRole("dialog", { name: "Random approach challenge" });
    const stage = runner.getByRole("main");
    await stage.press("h");
    await expect(page.getByText("Shot 3 of 10")).toBeVisible();
    await expect(runner.getByRole("status")).toHaveText("Saved");
    await stage.press("Control+z");
    await expect(page.getByText("Shot 2 of 10")).toBeVisible();
    await expect(target).toHaveText(second!);
  }
  await button(page, "Pause practice").click();
});
