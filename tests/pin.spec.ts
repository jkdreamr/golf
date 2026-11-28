import { test, expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { read, utils, write } from "xlsx";
import { readFile } from "node:fs/promises";
import { DEMO_ROUNDS } from "../src/data/demo";
import { scoringTrend } from "../src/app/landing/trend";
import { scoreRelation } from "../src/app/ui/scorecard";

test("records a partial round, keeps zero and false, and shows it in Journal", async ({ page }) => {
  await page.goto("/#game");
  await page.getByRole("button", { name: "Record a Round" }).click();
  await page.getByRole("textbox", { name: "Course Name" }).fill("Pine Ridge");
  await page.getByRole("button", { name: "9", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Hole 1 par", exact: true }).fill("4");
  await page.getByRole("combobox", { name: /Entry/ }).selectOption("table");
  await button(page, "Start Round").click();
  await page.getByRole("spinbutton", { name: "Hole 1 score", exact: true }).fill("4");
  await page.getByRole("spinbutton", { name: "Hole 1 putts", exact: true }).fill("0");
  await page.getByRole("combobox", { name: "Hole 1 GIR", exact: true }).selectOption("false");
  await button(page, "Close dialog").click();
  await page.reload();
  const resume = button(page, "Resume Round: Pine Ridge");
  await resume.click();
  await expect(page.getByRole("dialog", { name: "Spreadsheet" })).toBeVisible();
  await button(page, "Hole by hole").click();
  await button(page, "Close round").click();
  await page.reload();
  await resume.click();
  await expect(page.getByRole("dialog", { name: "Record round" })).toBeVisible();
  await button(page, "More").click();
  await button(page, "Spreadsheet").click();
  await page.getByRole("button", { name: "Finish round", exact: true }).click();
  await button(page, "Done").click();
  await expect(button(page, /Pine Ridge.*Last round/)).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search History" }).fill("pine");
  await button(page, /Pine Ridge/).click();
  await button(page, "Edit holes").click();
  await button(page, "Spreadsheet").click();
  await expect(page.getByRole("spinbutton", { name: "Hole 1 putts", exact: true })).toHaveValue("0");
  await expect(page.getByRole("combobox", { name: "Hole 1 GIR", exact: true })).toHaveValue("false");
  await expect(page.getByRole("spinbutton", { name: "Hole 2 score", exact: true })).toHaveValue("");
  await button(page, "Close dialog").click();
  await expect(page.getByRole("heading", { name: "Pine Ridge" })).toBeVisible();
  await button(page, "Record").click();
  await page.getByRole("link", { name: "Journal entry", exact: true }).click();
  const note = page.getByRole("dialog", { name: "New journal entry" });
  await expect(note).toBeVisible();
  await note.getByRole("textbox", { name: "Title", exact: true }).fill("Round reflection");
  await note.getByRole("button", { name: "Save Entry" }).click();
  await expect(note).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Search History" }).fill("");
  await expect(button(page, /Round reflection/)).toBeVisible();
});

test("opens offline after precaching and keeps demo data out of Journal", async ({ page, context }) => {
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 10_000 }).toBe("activated");
  await context.setOffline(true);
  const response = await page.reload();
  expect(response?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole("heading", { name: "Your golf. In focus." })).toBeVisible();
  await page.goto("/#demo");
  await expect(page.getByRole("heading", { name: "Game Trends" })).toBeVisible();
  await page.getByRole("button", { name: /^Fairways / }).click();
  await page.getByRole("slider", { name: "Select Round on Chart" }).press("End");
  await expect(page.getByRole("slider", { name: "Select Round on Chart" })).toHaveAttribute("aria-valuenow", String(DEMO_ROUNDS.length - 1));
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No entries yet" })).toBeVisible();
  await context.setOffline(false);
});

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });

test("keeps unfinished tournament results private outside the recorder", async ({ page }) => {
  await page.goto("/#game");
  await button(page, "Record a Round").click();
  await page.getByRole("textbox", { name: "Course Name" }).fill("Tournament Course");
  await page.getByRole("combobox", { name: "Classify As" }).selectOption("tournament");
  await page.getByRole("spinbutton", { name: "Hole 1 par", exact: true }).fill("4");
  await button(page, "Start Round").click();
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("3");
  await expect(page.getByText("Saved on this Device", { exact: true })).toBeAttached();
  await button(page, "Close round").click();
  await expect(page.getByText("In progress", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await expect(page.getByText(/In progress/)).toBeVisible();
  await expect(page.locator(".journal-score")).toHaveCount(0);
});

test("spreadsheet keeps distraction-free tournament controls hidden after switching and resuming", async ({ page }) => {
  await page.goto("/#game");
  await button(page, "Record a Round").click();
  await page.getByRole("textbox", { name: "Course Name" }).fill("Distraction-Free Links");
  await page.getByRole("spinbutton", { name: "Hole 1 par", exact: true }).fill("4");
  await page.getByRole("checkbox", { name: /Distraction-free tournament mode/ }).check();
  await button(page, "Start Round").click();
  await button(page, "More").click();
  await button(page, "Spreadsheet").click();

  const spreadsheet = page.getByRole("dialog", { name: "Spreadsheet" });
  const score = spreadsheet.getByRole("spinbutton", { name: "Hole 1 score" });
  const putts = spreadsheet.getByRole("spinbutton", { name: "Hole 1 putts" });
  const extraColumns = spreadsheet.getByRole("columnheader", { name: /^(GIR|Fairway|Penalties)$/ });
  const extraControls = spreadsheet.getByLabel(/^Hole \d+ (GIR|fairway|penalties)$/);
  for (const session of ["switched", "resumed"]) {
    await expect(score).toBeVisible();
    await expect(putts).toBeVisible();
    await expect(extraColumns).toHaveCount(0, { timeout: 1000 });
    await expect(extraControls).toHaveCount(0);
    if (session === "switched") {
      await score.fill("4");
      await putts.fill("2");
      await spreadsheet.getByRole("button", { name: "Close dialog" }).click();
      await page.reload();
      await button(page, "Resume Round: Distraction-Free Links").click();
    }
  }
  await expect(score).toHaveValue("4");
  await expect(putts).toHaveValue("2");
  await spreadsheet.getByRole("button", { name: "Finish round" }).click();
  await button(page, "Done").click();
  await button(page, /Distraction-Free Links.*Last round/).click();
  await button(page, "Edit holes").click();
  await button(page, "Spreadsheet").click();
  await expect(extraColumns).toHaveCount(3);
  await expect(spreadsheet.getByRole("combobox", { name: "Hole 1 fairway", exact: true })).toBeEnabled();
});

test("interactive landing and direct chart scrubbing use isolated sample data", async ({ page, isMobile, browserName, colorScheme }) => {
  await page.goto("/");
  async function pressPreview(control: Locator) {
    if (browserName !== "chromium") {
      await control.click();
      return;
    }
    let point: { x: number; y: number } | null = null;
    await expect.poll(async () => {
      point = await control.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        const center = { x: x + width / 2, y: y + height / 2 };
        return element.contains(document.elementFromPoint(center.x, center.y)) ? center : null;
      });
      return point;
    }).not.toBeNull();
    if (isMobile) await page.touchscreen.tap(point!.x, point!.y);
    else await page.mouse.click(point!.x, point!.y);
  }
  const positive = colorScheme === "dark" ? "rgb(48, 209, 88)" : "rgb(28, 114, 52)";
  const negative = colorScheme === "dark" ? "rgb(255, 147, 140)" : "rgb(191, 39, 36)";
  const neutral = colorScheme === "dark" ? "rgb(199, 199, 204)" : "rgb(86, 86, 92)";
  const strokeForChange = (change: number) => change < 0 ? positive : change > 0 ? negative : neutral;
  const trendStroke = (rounds: typeof DEMO_ROUNDS) => {
    const toPar = (round: (typeof rounds)[number]) => round.holes.reduce((sum, { score, par }) => sum + score! - par!, 0) / round.holeCount;
    return strokeForChange(toPar(rounds.at(-1)!) - toPar(rounds[0]));
  };
  const chapters = page.getByRole("navigation", { name: "Landing chapters" });
  const stage = page.locator(".yardage-stage");
  await expect(stage).toHaveAttribute("data-motion", /static|scrub/);
  async function jump(label: string, target: string, progress: number) {
    if (await chapters.isVisible()) {
      await chapters.getByRole("link", { name: label }).click();
    } else {
      if (await stage.getAttribute("data-motion") === "static") {
        await page.locator(target).scrollIntoViewIfNeeded();
      } else {
        await stage.evaluate((element, progress) => {
          const track = element.parentElement!.getBoundingClientRect();
          window.scrollTo({ top: scrollY + track.top + (track.height - element.clientHeight) * progress, behavior: "instant" });
        }, progress);
      }
    }
  }
  await jump("Trends", "#chapter-trends", .54);
  const preview = page.getByRole("region", { name: "Interactive Game preview" });
  const { average } = scoringTrend;
  const landingChange = average.at(-1)! - average[0];
  const landingNeutral = colorScheme === "dark" ? "rgb(161, 161, 166)" : "rgb(110, 110, 115)";
  await expect(preview.locator(".chart-line")).toHaveCSS("stroke",
    landingChange < 0 ? "rgb(52, 199, 89)" : landingChange > 0 ? "rgb(255, 59, 48)" : landingNeutral);
  await page.locator(".yardage-nav").getByRole("link", { name: "Pin." }).click();
  const instrument = page.getByRole("region", { name: "Interactive Record preview" });
  await pressPreview(instrument.getByRole("button", { name: /^Go to hole 3,/ }));
  await expect(instrument.locator(".pin-hole-label")).toContainText("Hole 3");
  const signature = page.locator(".yardage-signature path").first();
  const originalSignature = await signature.getAttribute("d");
  expect(originalSignature).toBeTruthy();
  await pressPreview(instrument.getByRole("button", { name: "Increase strokes" }));
  await expect(signature).not.toHaveAttribute("d", originalSignature!);
  await pressPreview(instrument.getByRole("button", { name: "Next hole" }));
  await expect(instrument.locator(".pin-hole-label")).toContainText("Hole 4");
  const beforeEdit = await signature.getAttribute("d");
  await jump("Scorecard", "#chapter-scorecard", .18);
  await pressPreview(page.getByRole("button", { name: "Add one stroke" }));
  await expect(signature).not.toHaveAttribute("d", beforeEdit!);
  await jump("Practice", "#chapter-practice", .73);
  const focus = page.getByRole("region", { name: "Interactive Focus preview" });
  await pressPreview(focus.getByRole("button", { name: "Generate practice session" }));
  await expect(focus.getByRole("heading", { name: "Up & down challenge" })).toBeFocused();
  await pressPreview(focus.getByRole("button", { name: "Saved par" }));
  await expect(focus.getByRole("status")).toContainText("Attempt 2 of 10 · 1 save");
  await pressPreview(focus.getByRole("button", { name: "Reset demo" }));
  await expect(focus.getByRole("button", { name: "Generate practice session" })).toBeVisible();
  await page.locator(".yardage-nav").getByRole("link", { name: "Pin." }).click();
  await pressPreview(page.getByRole("link", { name: "Try the demo" }));
  await expect(page.getByText(new RegExp(`^Avg\\. (to par|strokes) per 18 · ${DEMO_ROUNDS.length} rounds$`))).toBeVisible();
  await expect(page.locator(".chart-raw-points circle")).toHaveCount(DEMO_ROUNDS.length);
  await button(page, "Raw rounds").click();
  const chart = page.getByRole("slider", { name: "Select Round on Chart" });
  const svg = chart.locator("svg");
  await expect(svg.locator(".chart-line")).toHaveAttribute("d", new RegExp(`^M[^MC]+(?:C[^MC]+){${DEMO_ROUNDS.length - 1}}$`));
  const path = (await svg.locator(".chart-line").getAttribute("d"))!;
  const stops = path.slice(1).split("C").map((segment) => Number(segment.split(" ").at(-1)!.split(",")[0]));
  const dates = DEMO_ROUNDS.slice(0, 3).map(({ startedAt }) => Date.parse(startedAt));
  expect((stops[1] - stops[0]) / (stops[2] - stops[1])).toBeCloseTo((dates[1] - dates[0]) / (dates[2] - dates[1]), 6);
  const yearCutoff = Date.parse(DEMO_ROUNDS.at(-1)!.startedAt) - 365 * 24 * 60 * 60 * 1000;
  const ranges = [
    ["5 rounds", DEMO_ROUNDS.slice(-5)],
    ["20 rounds", DEMO_ROUNDS.slice(-20)],
    ["1 year", DEMO_ROUNDS.filter(({ startedAt }) => Date.parse(startedAt) >= yearCutoff)],
    ["All", DEMO_ROUNDS]
  ] as const;
  for (const [range, rounds] of ranges) {
    await button(page, range).click();
    await expect(svg.locator(".chart-line")).toHaveCSS("stroke", trendStroke(rounds));
  }
  const { score, par } = DEMO_ROUNDS.at(-1)!.holes[3];
  const relation = scoreRelation(score, par);
  await expect(button(page, /Hole 4, Score/)).toHaveClass(new RegExp(`scorecard__cell--${relation === "albatross" ? "eagle" : relation}`));
  await button(page, /Hole 3, Score/).click();
  await expect(page.locator(".instrument-footer")).toContainText("Hole 3");
  await button(page, /Hole 3, Score/).press("ArrowRight");
  await expect(page.locator(".instrument-footer")).toContainText("Hole 4");
  await button(page, "Back 9").click();
  await expect(page.locator(".instrument-footer")).toContainText("Hole 10");
  await button(page, "Putts").click();
  await expect(button(page, /Hole 10, Putts/)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("combobox", { name: "Chart Metric", exact: true })).toHaveCount(0);
  await button(page, "More metrics").click();
  await button(page, "Putts / hole").click();
  await expect(page.getByRole("heading", { name: "Putts / hole", exact: true })).toBeVisible();
  await expect(button(page, /^Putts /)).toHaveAttribute("aria-pressed", "true");
  await button(page, "More metrics").click();
  await button(page, "Penalties / hole").click();
  await expect(page.getByRole("heading", { name: "Penalties / hole", exact: true })).toBeVisible();
  await button(page, /^Fairways /).click();
  await expect(button(page, /^Fairways /)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Fairways hit", exact: true })).toBeVisible();
  await button(page, "5 rounds").click();
  await page.mouse.move(0, 0);
  const idleStroke = await svg.locator(".chart-line").evaluate((line) => getComputedStyle(line).stroke);
  await chart.press("End");
  await expect(chart).toHaveAttribute("aria-valuenow", "4");
  await chart.press("ArrowLeft");
  await expect(chart).toHaveAttribute("aria-valuenow", "3");
  await svg.scrollIntoViewIfNeeded();
  await expect(svg.locator(".chart-line")).toHaveAttribute("d", /^M[^MC]+(?:C[^MC]+){4}$/);
  await expect(svg.locator(".chart-line")).toHaveCSS("stroke-linejoin", "round");
  await expect(svg.locator(".chart-line")).toHaveCSS("stroke-width", "2px");
  await expect(svg.locator(".chart-baseline")).toHaveCSS("stroke-dasharray", "1px, 5px");
  await expect(svg.locator(".chart-average")).toHaveCount(0);
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-valuenow", "0");
  await chart.press("ArrowRight");
  await expect(chart).toHaveAttribute("aria-valuenow", "1");
  const point = svg.locator("circle");
  await chart.press("End");
  await svg.evaluate((plot) => plot.scrollIntoView({ block: "center", behavior: "instant" }));
  const plot = (await svg.boundingBox())!;
  const viewWidth = await svg.evaluate((element: SVGSVGElement) => element.viewBox.baseVal.width);
  const [, firstRoundX, secondRoundX] = (await svg.locator(".chart-line").getAttribute("d"))!
    .slice(1).split("C").map((segment) => Number(segment.split(" ").at(-1)!.split(",")[0]));
  const x = plot.x + (firstRoundX + (secondRoundX - firstRoundX) / 3) / viewWidth * plot.width;
  const y = plot.y + plot.height / 2;
  const touch = isMobile && browserName === "chromium" ? await page.context().newCDPSession(page) : null;
  if (touch) await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  else {
    await page.mouse.move(x, y);
    await page.mouse.down();
  }
  await expect(chart).toHaveAttribute("aria-valuenow", "1");
  await expect(svg.locator(".chart-line")).toHaveAttribute("mask", /^url/);
  await expect(svg.locator(".chart-line")).toHaveCSS("stroke", idleStroke);
  await expect.poll(async () => {
    const cursor = (await point.boundingBox())!;
    return Math.abs(cursor.x + cursor.width / 2 - x);
  }).toBeLessThan(1.1);
  await expect(page.locator(".chart__reading")).toContainText("Single Round:");
  if (touch) {
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await touch.detach();
  } else await page.mouse.up();
  await expect(chart).toHaveAttribute("aria-valuenow", "4");
  if (isMobile && browserName === "webkit") {
    await page.touchscreen.tap(x, y);
    await expect(chart).toHaveAttribute("aria-valuenow", "4");
  }
  await button(page, "More metrics").click();
  await page.getByRole("checkbox", { name: "Moving average" }).check();
  await page.getByRole("dialog", { name: "More metrics" }).getByRole("button", { name: "Close dialog" }).click();
  await expect(svg.locator(".chart-average")).toBeVisible();
  await page.getByRole("link", { name: "Journal" }).click();
  await expect(page.getByRole("heading", { name: "No entries yet" })).toBeVisible();
});

test("the landing keeps Open app reachable after the mobile hero", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const open = page.locator(".yardage-nav").getByRole("link", { name: "Open app" });
  await expect(open).toBeInViewport();
  await expect(page.getByRole("navigation", { name: "Landing chapters" })).toHaveCount(0);
  const stage = page.locator(".yardage-stage");
  await stage.evaluate((element) => {
    const story = element.parentElement!.getBoundingClientRect();
    window.scrollTo({ top: scrollY + story.top + (story.height - element.clientHeight) * .54, behavior: "instant" });
  });
  await expect(page.getByRole("region", { name: "Interactive Game preview" })).toBeInViewport();
  await expect(open).toBeInViewport();
  await open.click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
});

test("Game compares equivalent scoring windows and keeps tile values on one line", async ({ page, colorScheme }) => {
  const rows = Array.from({ length: 10 }, (_, i) => `Course ${i + 1},2025-01-${10 + i},Blue,9,1,4,${i < 5 ? 5 : 4},2,hit`);
  await page.goto("/#data");
  await button(page, "Import").click();
  await page.getByLabel("CSV or XLSX File").setInputFiles({
    name: "rounds.csv", mimeType: "text/csv",
    buffer: Buffer.from(["Course,Date,Tee,Holes,Hole,Par,Score,Putts,Fairway", ...rows].join("\n"))
  });
  await button(page, "Import Rounds").click();
  await expect(page.getByText("Imported 10 rounds; skipped 0 duplicates.")).toBeVisible();
  await page.getByRole("link", { name: "Game", exact: true }).click();
  await expect(page.getByText("Avg. to par per 18 · 10 rounds")).toBeVisible();
  await expect(page.locator(".chart-raw-points circle")).toHaveCount(10);
  const smoothedPath = await page.locator(".chart-line").getAttribute("d");
  await button(page, "Raw rounds").click();
  await expect(page.locator(".chart-raw-points circle")).toHaveCount(0);
  await expect(page.locator(".chart-line")).not.toHaveAttribute("d", smoothedPath!);
  await button(page, "5-round trend").click();
  await expect(page.getByText("Last 5: −18.0 vs previous 5")).toBeVisible();
  await button(page, "5 rounds").click();
  await expect(page.getByText("Avg. to par per 18 · 5 rounds")).toBeVisible();
  await expect(page.getByText("−18.0 vs previous 5", { exact: true })).toHaveAttribute("data-direction", "better");
  await button(page, "Raw rounds").click();
  await expect(page.locator(".chart-line")).toHaveCSS("stroke", colorScheme === "dark" ? "rgb(199, 199, 204)" : "rgb(86, 86, 92)");
  await expect(page.locator(".performance-chart")).toHaveCSS("height", page.viewportSize()!.width <= 720 ? "220px" : "320px");
  const values = page.locator(".performance-summary .metric-summary strong");
  await expect(values).toHaveCount(4);
  for (const value of await values.all()) {
    await expect(value).toHaveCSS("white-space", "nowrap");
    expect(await value.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  }
  await button(page, "20 rounds").click();
  await expect(page.locator(".pin-delta")).toHaveCount(0);
});

test("keeps Game filters when returning from a source scorecard", async ({ page }) => {
  await page.goto("/#data");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByLabel("CSV or XLSX File").setInputFiles({
    name: "rounds.csv", mimeType: "text/csv",
    buffer: Buffer.from("Course,Date,Tee,Holes,Hole,Par,Score,Putts\nFilter Links,2025-01-10,Blue,9,1,4,5,2")
  });
  await page.getByRole("button", { name: "Import Rounds" }).click();
  await expect(page.getByText("Imported 1 rounds; skipped 0 duplicates.")).toBeVisible();
  await page.getByRole("link", { name: "Game", exact: true }).click();
  const metric = page.getByRole("button", { name: /^Putts/ });
  const range = page.getByRole("button", { name: "5 rounds", exact: true });
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const course = page.getByRole("combobox", { name: "Course", exact: true });
  await course.selectOption("filter links");
  await metric.click();
  await range.click();
  if (page.viewportSize()!.width >= 1120) {
    await page.getByRole("slider", { name: "Select Round on Chart" }).press("Home");
    await page.getByRole("link", { name: "Open scorecard" }).click();
  } else {
    await page.getByRole("link", { name: "Open latest chart round" }).click();
  }
  await expect(page.getByRole("heading", { name: "Filter Links", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(metric).toHaveAttribute("aria-pressed", "true");
  await expect(range).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Filters · 1", exact: true }).click();
  await expect(course).toHaveValue("filter links");
});

async function finishEarly(page: Page) {
  if (!(await button(page, "Finish round").isVisible())) await button(page, "More").click();
  await button(page, "Finish round").click();
  await button(page, "Done").click();
}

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
  const modal = page.getByRole("dialog", { name: "Record round" });
  expect(await modal.evaluate((surface) => surface.scrollHeight <= surface.clientHeight)).toBe(true);
  const scorePad = page.getByRole("group", { name: "Stroke shortcuts" });
  await expect(scorePad.getByRole("button")).toHaveCount(9);
  await expect(scorePad.getByRole("button", { name: "Set 4 strokes" })).toBeVisible();
  const touchTargets = [button(page, "Decrease strokes"), score, button(page, "Increase strokes"), button(page, "Set 2 putts"), ...await scorePad.getByRole("button").all()];
  if (isMobile) for (const control of touchTargets) {
    const bounds = (await control.boundingBox())!;
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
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
    if (hole < 9) await page.getByRole("button", { name: "Next hole", exact: true }).last().click();
  }
  await button(page, "More").click();
  await button(page, "Undo Last Change").click();
  await expect(score).toHaveValue("");
  await score.fill("4");
  await expect(progress).toBeVisible();
  await expect(page.getByText("Saved on this Device", { exact: true })).toBeAttached();
  await page.reload();
  await expect(modal).toBeVisible();
  await button(page, "Close round").click();
  await button(page, /Resume Round: Juniper Live/).click();
  await button(page, /Go to hole 9, recorded/i).click();
  await expect(score).toHaveValue("4");
  await button(page, "Finish round").click();
  await button(page, "Done").click();
  await expect(button(page, /Juniper Live.*Last round/)).toBeVisible();
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await expect(page.getByText("9 holes · casual")).toBeVisible();
  await button(page, /Juniper Live/).click();
  await expect(button(page, /Hole 1, Score: 4/)).toBeVisible();
});

test("round completion distinguishes an albatross from an eagle", async ({ page }) => {
  await page.goto("/#game");
  await button(page, "Record a Round").click();
  await page.getByRole("textbox", { name: "Course Name" }).fill("Albatross Links");
  await page.getByRole("spinbutton", { name: "Hole 1 par", exact: true }).fill("5");
  await page.getByRole("spinbutton", { name: "Hole 2 par", exact: true }).fill("4");
  await button(page, "Start Round").click();
  const strokes = page.getByRole("spinbutton", { name: "Strokes on this Hole" });
  await strokes.fill("2");
  await button(page, "Next hole").click();
  await strokes.fill("2");
  await button(page, "More").click();
  await button(page, "Finish round").click();
  const completion = page.getByRole("dialog", { name: "Round complete" });
  await expect(completion.getByText("1 albatross", { exact: true })).toBeVisible();
  await expect(completion.getByText("1 eagle", { exact: true })).toBeVisible();
  await expect(completion.getByRole("button", { name: "Hole 1, Score: 2" })).toHaveClass(/scorecard__cell--eagle/);
});

test("short landscape Record scrolls its controls without covering Next hole", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await startRound(page, "Landscape Links");
  const main = page.locator(".pin-instrument__main");
  const next = button(page, "Next hole");
  const footerTop = (await next.boundingBox())!.y;
  expect(await main.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  const gir = page.getByRole("group", { name: "Green in Regulation" });
  await gir.scrollIntoViewIfNeeded();
  const bounds = (await gir.boundingBox())!;
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(footerTop);
  expect((await next.boundingBox())!.y).toBe(footerTop);
  await next.click();
  await expect(page.locator(".pin-hole-label")).toContainText("Hole 2");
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
  await finishEarly(page);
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
  await expect(page.locator(".pin-hole-label")).toHaveText("Hole 1");
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await finishEarly(page);
  await button(page, "Record").click();
  await page.getByRole("dialog").getByRole("button", { name: "Record a Round", exact: true }).click();
  await page.getByRole("combobox", { name: "Use a Saved Course" }).selectOption({ label: "Saved Course" });
  await expect(par).toBeEmpty();
  await expect(yardage).toBeEmpty();
});

const drills = [
  ["Putting ladder", "Made"],
  ["Lag putting", "Inside 3 ft"],
  ["Up & down challenge", "Up and down"],
  ["Wedge distance matrix", "7"],
  ["Random approach challenge", "Hit"],
  ["Club gapping", "7"]
] as const;

async function openRoutine(page: Page, name: string) {
  await page.goto("/#home");
  await page.goto("/#practice");
  await page.getByRole("region", { name: "Routines" }).getByRole("button", { name: new RegExp(`^${name.replace(/[&]/g, "\\$&")}\\b`) }).click();
  await page.getByRole("button", { name: /^Start/ }).click();
}

test("all six practice drills record and undo a result", async ({ page }) => {
  await page.goto("/#practice");
  await expect(page.locator(".eyebrow")).toHaveCount(0);
  for (const [routine, action] of drills) {
    await openRoutine(page, routine);
    const dialog = page.getByRole("dialog", { name: routine });
    expect(await dialog.evaluate((surface) => surface.scrollHeight <= surface.clientHeight)).toBe(true);
    if (routine === "Lag putting") await expect(dialog.getByText("Holed or inside 3 ft").first()).toBeVisible();
    await button(page, action).click();
    if (action === "7") {
      await button(page, "0").click();
      await button(page, routine === "Club gapping" ? "Next" : "Save").click();
      if (routine === "Club gapping") await button(page, "Save without total").click();
    }
    const undo = button(page, /^Undo/);
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(undo).toBeDisabled();
    await button(page, "Finish").click();
    await button(page, "Done").click();
  }
});

test("can undo the attempt that automatically completes a drill", async ({ page }) => {
  await openRoutine(page, "Up & down challenge");
  const saved = button(page, "Up and down");
  for (let i = 0; i < 10; i++) await saved.click();
  await expect(page.getByRole("dialog", { name: "Practice complete" })).toBeVisible();
  await button(page, "Undo last attempt").click();
  await expect(page.getByText("Attempt 10 of 10")).toBeVisible();
  await button(page, "Not saved").click();
  await expect(page.getByText(/saved · 90%/)).toBeVisible();
  await button(page, "Done").click();
});

test("template changes do not rename historical statistics", async ({ page }) => {
  await page.goto("/#data");
  await button(page, "Templates").click();
  await button(page, "New Template").click();
  await page.getByLabel("Template Name").fill("Trackable");
  await page.getByLabel("Label", { exact: true }).fill("Original Field");
  await button(page, "Save Template").click();
  await startRound(page, "Historical Course", "Trackable");
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await button(page, "More").click();
  await expect(page.getByLabel("Original Field", { exact: true })).toBeVisible();
  await page.getByLabel("Original Field", { exact: true }).fill("7");
  await finishEarly(page);
  await button(page, "More metrics").click();
  await button(page, "Original Field").click();
  await expect(page.getByRole("slider", { name: "Select Round on Chart" })).toHaveAttribute("aria-valuetext", /: 7\.00$/);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await button(page, "Templates").click();
  await page.locator(".journal-row").filter({ hasText: "Trackable" }).getByRole("button", { name: "Edit Template" }).click();
  await page.getByLabel("Label", { exact: true }).fill("Renamed Field");
  await button(page, "Save Template").click();
  await expect(page.getByRole("dialog", { name: "Stat template" })).not.toBeVisible();
  await page.getByRole("dialog", { name: "Templates", exact: true }).getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await button(page, /Historical Course/).click();
  await button(page, "Edit holes").click();
  await button(page, "Hole by hole").click();
  await button(page, "Go to hole 1, recorded").click();
  await button(page, "More").click();
  await expect(page.getByLabel("Original Field", { exact: true })).toHaveValue("7");
  await expect(page.getByLabel("Renamed Field", { exact: true })).toHaveCount(0);
});

test("changing a template unit keeps old and new trends separate", async ({ page }) => {
  await page.goto("/#data");
  await button(page, "Templates").click();
  await button(page, "New Template").click();
  await page.getByLabel("Template Name").fill("Distances");
  await page.getByLabel("Label", { exact: true }).fill("Carry");
  await page.getByLabel("Unit (optional)").fill("yd");
  await button(page, "Save Template").click();
  await startRound(page, "Yard Round", "Distances");
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await button(page, "More").click();
  await page.getByRole("spinbutton", { name: /Carry/ }).fill("100");
  await finishEarly(page);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await button(page, "Templates").click();
  await page.locator(".journal-row").filter({ hasText: "Distances" }).getByRole("button", { name: "Edit Template" }).click();
  await page.getByLabel("Unit (optional)").fill("m");
  await button(page, "Save Template").click();
  await startRound(page, "Metric Round", "Distances");
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await button(page, "More").click();
  await page.getByRole("spinbutton", { name: /Carry/ }).fill("91");
  await finishEarly(page);
  await button(page, "More metrics").click();
  await expect(button(page, /^Carry/)).toHaveCount(2);
  for (const [unit, value] of [["yd", "100"], ["m", "91"]]) {
    if (unit === "m") await button(page, "More metrics").click();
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
    await button(page, "Import").click();
    await page.getByLabel("CSV or XLSX File").setInputFiles(workbook);
    await page.getByRole("combobox", { name: "Course", exact: true }).selectOption({ label: "Venue" });
    await expect(page.getByText(/Workbook Course.*1 holes/)).toBeVisible();
    await button(page, "Import Rounds").click();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
  }
  await button(page, "Export").click();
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
  await button(page, "Close dialog").click();
  await button(page, "Print stat sheet").click();
  const [pdf] = await Promise.all([page.waitForEvent("download"), button(page, "Download PDF").click()]);
  expect((await readFile((await pdf.path())!)).subarray(0, 4).toString()).toBe("%PDF");
});

test("main screens have no WCAG A/AA axe violations or page overflow", async ({ page }) => {
  await startRound(page, "Accessibility Course");
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("4");
  await finishEarly(page);
  for (const [route, heading] of [["game", "Game"], ["journal", "Journal"], ["practice", "Practice"], ["data", "Settings"], ["demo", "Demo Scorecard"], ["home", "Home"], ["", "Your golf. In focus."]]) {
    await page.goto(route ? "/#" + route : "/");
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expect(page.locator("main select, main details, main textarea")).toHaveCount(0);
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
