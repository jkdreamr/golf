import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { read, utils, write } from "xlsx";
import { readFile } from "node:fs/promises";

test("records a partial round, keeps zero and false, and shows it in Journal", async ({ page }) => {
  await page.goto("/#game");
  await page.getByRole("button", { name: "Record a Round" }).click();
  await page.getByRole("textbox", { name: "Course Name" }).fill("Pine Ridge");
  await page.getByRole("button", { name: "9", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Hole 1 par", exact: true }).fill("4");
  await page.getByRole("button", { name: "Start Round", exact: true }).click();
  await page.getByRole("button", { name: "Spreadsheet", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Hole 1 score", exact: true }).fill("4");
  await page.getByRole("spinbutton", { name: "Hole 1 putts", exact: true }).fill("0");
  await page.getByRole("combobox", { name: "Hole 1 GIR", exact: true }).selectOption("false");
  await page.getByRole("button", { name: "Finish Round", exact: true }).click();
  await expect(page.getByRole("button", { name: /Review Scorecard/ })).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search History" }).fill("pine");
  await page.getByRole("button", { name: "Open Round" }).click();
  await page.getByRole("button", { name: "Spreadsheet", exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "Hole 1 putts", exact: true })).toHaveValue("0");
  await expect(page.getByRole("combobox", { name: "Hole 1 GIR", exact: true })).toHaveValue("false");
  await expect(page.getByRole("spinbutton", { name: "Hole 2 score", exact: true })).toHaveValue("");
});

test("opens offline after precaching and keeps demo data out of Journal", async ({ page, context }) => {
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 10_000 }).toBe("activated");
  await context.setOffline(true);
  const response = await page.reload();
  expect(response?.fromServiceWorker()).toBe(true);
  await page.getByRole("link", { name: "Try the Demo" }).click();
  await expect(page.getByRole("heading", { name: "Game Trends" })).toBeVisible();
  await page.getByRole("button", { name: /^Fairways / }).click();
  await page.getByRole("slider", { name: "Select Round on Chart" }).press("End");
  await expect(page.getByRole("slider", { name: "Select Round on Chart" })).toHaveAttribute("aria-valuenow", "4");
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No activity yet." })).toBeVisible();
  await context.setOffline(false);
});

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });

test("keeps unfinished tournament results private outside the recorder", async ({ page }) => {
  await page.goto("/#game");
  await button(page, "Record a Round").click();
  await page.getByRole("textbox", { name: "Course Name" }).fill("Tournament Course");
  await page.getByRole("combobox", { name: "Classification" }).selectOption("tournament");
  await page.getByRole("spinbutton", { name: "Hole 1 par", exact: true }).fill("4");
  await button(page, "Start Round").click();
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("3");
  await expect(page.getByText("Saved on this Device", { exact: true })).toBeAttached();
  await button(page, "Back to Game").click();
  await expect(page.getByText("In progress", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await expect(page.getByText(/In progress/)).toBeVisible();
  await expect(page.locator(".journal-score")).toHaveCount(0);
});

test("interactive landing and direct chart scrubbing use isolated sample data", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(button(page, /Hole 4, Score/)).toHaveClass(/scorecard__cell--eagle/);
  await button(page, /Hole 3, Score/).click();
  await expect(page.locator(".instrument-footer")).toContainText("Hole 3");
  await button(page, /Hole 3, Score/).press("ArrowRight");
  await expect(page.locator(".instrument-footer")).toContainText("Hole 4");
  await button(page, "Back 9").click();
  await expect(page.locator(".instrument-footer")).toContainText("Hole 10");
  await button(page, "Putts").click();
  await expect(button(page, /Hole 10, Putts/)).toHaveAttribute("aria-pressed", "true");
  await button(page, "Review This Round").click();
  await expect(page.getByRole("region", { name: "Sample Round Summary" })).toBeVisible();
  await button(page, "Made").click();
  await expect(page.getByText("1 of 1 made", { exact: true })).toBeVisible();
  await button(page, "Undo").click();
  await expect(page.getByText("0 of 0 made", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Try the Demo" }).click();
  await expect(page.getByRole("combobox", { name: "Chart Metric", exact: true })).toHaveCount(0);
  await page.getByText("More Metrics", { exact: true }).click();
  await button(page, "Putts / hole").click();
  await expect(page.getByRole("heading", { name: "Putts / hole", exact: true })).toBeVisible();
  await expect(button(page, "Putts / hole")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Penalties / hole").click();
  await expect(page.getByRole("heading", { name: "Penalties / hole", exact: true })).toBeVisible();
  await page.getByText("More Metrics", { exact: true }).click();
  await button(page, /^Fairways /).click();
  await expect(button(page, /^Fairways /)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Fairways hit", exact: true })).toBeVisible();
  const chart = page.getByRole("slider", { name: "Select Round on Chart" });
  await chart.press("End");
  await expect(chart).toHaveAttribute("aria-valuenow", "4");
  await chart.press("ArrowLeft");
  await expect(chart).toHaveAttribute("aria-valuenow", "3");
  const svg = chart.locator("svg");
  await svg.scrollIntoViewIfNeeded();
  const point = svg.locator("circle").nth(1);
  const bounds = (await point.boundingBox())!;
  if (isMobile) await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  else await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await expect(chart).toHaveAttribute("aria-valuenow", "1");
  await expect(page.locator(".chart__reading")).toContainText("Single Round:");
  await page.getByRole("link", { name: "Journal" }).click();
  await expect(page.getByRole("heading", { name: "No activity yet." })).toBeVisible();
});

async function startRound(page: Page, course: string, template?: string) {
  await page.goto("/#game");
  await button(page, "Record").click();
  await page.getByRole("dialog").getByRole("button", { name: "Record a Round", exact: true }).click();
  await page.getByRole("textbox", { name: "Course Name" }).fill(course);
  await button(page, "9").click();
  if (template) await page.getByRole("combobox", { name: "Stat Sheet" }).selectOption({ label: template });
  await button(page, "Start Round").click();
  await expect(page.getByRole("heading", { name: course, exact: true }).first()).toBeVisible();
}

test("live nine holes survive undo, autosave, reload, and finish", async ({ page, isMobile }) => {
  await startRound(page, "Juniper Live");
  const score = page.getByRole("spinbutton", { name: "Strokes on this Hole" });
  const progress = page.getByRole("button", { name: "Go to hole 1, recorded", exact: true });
  const steppers = [button(page, "Decrease strokes"), score, button(page, "Increase strokes")];
  if (isMobile) for (const control of steppers) {
    const bounds = (await control.boundingBox())!;
    expect(bounds.width).toBeGreaterThanOrEqual(56);
    expect(bounds.height).toBeGreaterThanOrEqual(64);
  }
  for (let hole = 1; hole <= 9; hole += 1) {
    await score.fill(String(hole === 9 ? 5 : 4));
    if (hole === 1) {
      await button(page, "Set 2 putts").click();
      await expect(button(page, "Set 2 putts")).toHaveAttribute("aria-pressed", "true");
      await button(page, "Increase strokes").click();
      await expect(score).toHaveValue("5");
      await button(page, "Decrease strokes").click();
      await expect(score).toHaveValue("4");
    }
    if (hole < 9) await page.getByRole("button", { name: "Next Hole", exact: true }).last().click();
  }
  await button(page, "Undo Last Change").click();
  await expect(score).toHaveValue("");
  await score.fill("4");
  await expect(progress).toBeVisible();
  await expect(page.getByText("Saved on this Device", { exact: true })).toBeVisible();
  await page.reload();
  await button(page, /9 of 9 holes entered.*Resume Round/).click();
  await button(page, /Go to hole 9, recorded/i).click();
  await expect(score).toHaveValue("4");
  await button(page, "Finish Round").click();
  await expect(button(page, /Juniper Live.*Review Scorecard/)).toBeVisible();
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await expect(page.getByText("round, 9 holes, casual")).toBeVisible();
  await button(page, "Open Round").click();
  await expect(page.getByRole("spinbutton", { name: "Strokes on this Hole" })).toHaveValue("4");
});

test("adding a tee starts with a blank course card", async ({ page }) => {
  await page.goto("/#game");
  await button(page, "Record a Round").click();
  await page.getByRole("textbox", { name: "Course Name" }).fill("Saved Course");
  await page.getByRole("textbox", { name: /Tees/ }).fill("Blue");
  await page.getByRole("spinbutton", { name: "Hole 1 par", exact: true }).fill("4");
  await page.getByRole("spinbutton", { name: "Hole 1 yardage", exact: true }).fill("380");
  await button(page, "Start Round").click();
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await button(page, "Finish Round").click();
  await button(page, "Record").click();
  await page.getByRole("dialog").getByRole("button", { name: "Record a Round", exact: true }).click();
  await page.getByRole("combobox", { name: "Use a Saved Course" }).selectOption({ label: "Saved Course" });
  const par = page.getByRole("spinbutton", { name: "Hole 1 par", exact: true });
  const yardage = page.getByRole("spinbutton", { name: "Hole 1 yardage", exact: true });
  await expect(par).toHaveValue("4");
  await expect(yardage).toHaveValue("380");
  await page.getByRole("combobox", { name: /Tees/ }).selectOption({ label: "Add a tee" });
  await expect(par).toBeEmpty();
  await expect(yardage).toBeEmpty();
  await page.getByRole("combobox", { name: /Tees/ }).selectOption({ label: "Blue" });
  await expect(par).toHaveValue("4");
  await expect(yardage).toHaveValue("380");
  await par.clear();
  await yardage.clear();
  await button(page, "Start Round").click();
  await expect(page.locator(".hole-entry__number")).toHaveText(/Hole 1\s*Par not set/);
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await button(page, "Finish Round").click();
  await button(page, "Record").click();
  await page.getByRole("dialog").getByRole("button", { name: "Record a Round", exact: true }).click();
  await page.getByRole("combobox", { name: "Use a Saved Course" }).selectOption({ label: "Saved Course" });
  await expect(par).toBeEmpty();
  await expect(yardage).toBeEmpty();
});

const drills = [
  ["Putting ladder", "Made"],
  ["Lag putting", "Inside the Circle"],
  ["Up & down challenge", "Saved"],
  ["Wedge distance matrix", "Save Carry", /Measured Carry/],
  ["Random approach challenge", "On the Green"],
  ["Club gapping", "Save Measurement", /Carry.*yd/]
] as const;

test("all six practice drills record and undo a result", async ({ page }) => {
  await page.goto("/#practice");
  await expect(page.getByText("Practice instrument", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Six ways to work", { exact: true })).toHaveCount(0);
  await expect(page.locator(".routine-row__mark, .routine-row__content .eyebrow")).toHaveCount(0);
  for (const [routine, action, input] of drills) {
    const card = page.locator(".routine-row").filter({ has: page.getByRole("heading", { name: routine, exact: true }) });
    await card.getByRole("button", { name: "Start", exact: true }).click();
    if (input) await page.getByRole("spinbutton", { name: input }).fill("70");
    await button(page, action).click();
    await expect(page.locator(".attempt-log__row")).toHaveCount(1);
    await button(page, "Undo Last").click();
    await expect(page.locator(".attempt-log__row")).toHaveCount(0);
    await expect(button(page, "Undo Last")).toBeDisabled();
    await button(page, "Finish Session").click();
  }
});

test("template changes do not rename historical statistics", async ({ page }) => {
  await page.goto("/#data");
  await button(page, "New Template").click();
  await page.getByLabel("Template Name").fill("Trackable");
  await page.getByLabel("Label", { exact: true }).fill("Original Field");
  await button(page, "Save Template").click();
  await startRound(page, "Historical Course", "Trackable");
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await expect(page.getByLabel("Original Field", { exact: true })).toBeVisible();
  await page.getByLabel("Original Field", { exact: true }).fill("7");
  await button(page, "Finish Round").click();
  await page.getByText("More Metrics", { exact: true }).click();
  await button(page, "Original Field").click();
  await expect(page.getByRole("slider", { name: "Select Round on Chart" })).toHaveAttribute("aria-valuetext", /: 7\.00$/);
  await page.getByRole("link", { name: "Data", exact: true }).click();
  await page.locator(".journal-row").filter({ hasText: "Trackable" }).getByRole("button", { name: "Edit Template" }).click();
  await page.getByLabel("Label", { exact: true }).fill("Renamed Field");
  await button(page, "Save Template").click();
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await button(page, "Open Round").click();
  await button(page, "Go to hole 1, recorded").click();
  await expect(page.getByLabel("Original Field", { exact: true })).toHaveValue("7");
  await expect(page.getByLabel("Renamed Field", { exact: true })).toHaveCount(0);
});

test("changing a template unit keeps old and new trends separate", async ({ page }) => {
  await page.goto("/#data");
  await button(page, "New Template").click();
  await page.getByLabel("Template Name").fill("Distances");
  await page.getByLabel("Label", { exact: true }).fill("Carry");
  await page.getByLabel("Unit (optional)").fill("yd");
  await button(page, "Save Template").click();
  await startRound(page, "Yard Round", "Distances");
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await page.getByRole("spinbutton", { name: /Carry/ }).fill("100");
  await button(page, "Finish Round").click();
  await page.getByRole("link", { name: "Data", exact: true }).click();
  await page.locator(".journal-row").filter({ hasText: "Distances" }).getByRole("button", { name: "Edit Template" }).click();
  await page.getByLabel("Unit (optional)").fill("m");
  await button(page, "Save Template").click();
  await startRound(page, "Metric Round", "Distances");
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await page.getByRole("spinbutton", { name: /Carry/ }).fill("91");
  await button(page, "Finish Round").click();
  await page.getByText("More Metrics", { exact: true }).click();
  await expect(button(page, /^Carry/)).toHaveCount(2);
  for (const [unit, value] of [["yd", "100"], ["m", "91"]]) {
    await button(page, `Carry (${unit})`).click();
    const chart = page.getByRole("slider", { name: "Select Round on Chart" });
    await expect(chart).toHaveAttribute("aria-valuemax", "0");
    await expect(chart).toHaveAttribute("aria-valuetext", new RegExp(`: ${value}\\.00$`));
  }
});

test("XLSX import previews mappings, preserves zero and false, deduplicates, and exports", async ({ page }) => {
  const book = utils.book_new();
  utils.book_append_sheet(book, utils.aoa_to_sheet([
    ["Venue", "Date", "Tee", "Holes", "Hole", "Par", "Score", "Putts", "GIR", "Penalties", "Custom Note"],
    ["Workbook Course", "2025-01-15", "Blue", 9, 1, 4, 4, 0, false, 0, "A custom value"]
  ]), "Rounds");
  const workbook = { name: "rounds.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: write(book, { type: "buffer", bookType: "xlsx" }) as Buffer };
  await page.goto("/#data");
  for (const message of ["Imported 1 rounds; skipped 0 duplicates.", "Imported 0 rounds; skipped 1 duplicates."]) {
    await page.getByLabel("CSV or XLSX File").setInputFiles(workbook);
    await page.getByRole("combobox", { name: "Course", exact: true }).selectOption({ label: "Venue" });
    await expect(page.getByText(/Workbook Course.*1 holes/)).toBeVisible();
    await button(page, "Import Rounds").click();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
  }
  for (const format of ["XLSX", "CSV"]) {
    const [download] = await Promise.all([page.waitForEvent("download"), button(page, format).click()]);
    const filename = await download.path();
    expect(filename).not.toBeNull();
    const result = read(await readFile(filename!), { raw: format === "CSV" });
    const [record] = utils.sheet_to_json<Record<string, unknown>>(result.Sheets[result.SheetNames[0]]);
    expect(record).toMatchObject({ Course: "Workbook Course", "Custom Note": "A custom value" });
    expect(String(record.Putts)).toBe("0");
    expect(String(record.Penalties)).toBe("0");
    expect(String(record.GIR).toLowerCase()).toBe("false");
  }
  await button(page, "Printable Sheet").click();
  const [pdf] = await Promise.all([page.waitForEvent("download"), button(page, "Download PDF").click()]);
  expect((await readFile((await pdf.path())!)).subarray(0, 4).toString()).toBe("%PDF");
});

test("main screens have no WCAG A/AA axe violations or page overflow", async ({ page }) => {
  await startRound(page, "Accessibility Course");
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await button(page, "Finish Round").click();
  for (const [route, heading] of [["game", "Game"], ["journal", "Journal"], ["practice", "Practice"], ["data", "Your data"], ["demo", "Demo Scorecard"], ["home", "Your golf journal."]]) {
    await page.goto("/#" + route);
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect.soft(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })), route).toEqual([]);
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), route).toBe(true);
    const tiny = await page.locator("main").evaluate((main) => [...main.querySelectorAll<HTMLElement>("*")].flatMap((element) => {
      if (!element.getClientRects().length || element.closest(".sr-only, [aria-hidden=true]") || ![...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) return [];
      return parseFloat(getComputedStyle(element).fontSize) < 11 ? [(element.textContent ?? "").trim()] : [];
    }));
    expect.soft(tiny, `${route}: visible text under 11px`).toEqual([]);
  }
});
