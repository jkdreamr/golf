import { expect, test, type Page } from "@playwright/test";
import type { AggregateRound, JournalEntry, PracticeSession, Round } from "../../domain/types";
import { chartSamples } from "../viz/instrument-fixtures";
import { DEFAULT_ROUTINES } from "../../data/templates";

async function seed(page: Page, includeDistances = false) {
  await page.clock.setFixedTime(new Date("2025-06-21T17:00:00.000Z"));
  const date = (day: number) => `2025-06-${String(day).padStart(2, "0")}T17:00:00.000Z`;
  const rounds: Round[] = Array.from({ length: 18 }, (_, index) => {
    const startedAt = date(index + 1);
    return {
      id: `fixture-${index}`, courseId: null, courseName: index === 17 ? "Sandpiper Dunes" : "Laurel Ridge", teeId: null, teeName: "Blue", holeCount: 9,
      startedAt, completedAt: startedAt, status: "complete", classification: index % 5 === 0 ? "competitive" : "casual", tournamentMode: false,
      templateId: "putting", templateName: "Putting", templateFields: [{ id: "first-putt", label: "First putt distance", unit: "ft", kind: "number", min: 0, max: null, choices: [] }], notes: "", tags: [], createdAt: startedAt, updatedAt: startedAt,
      holes: Array.from({ length: 9 }, (_, hole) => ({ number: hole + 1, par: hole % 4 ? 4 : 3, yardage: null, played: true,
        score: (hole % 4 ? 4 : 3) + Number((hole * 3 + index * 2) % 13 < Math.max(1, 9 - index / 2)), putts: hole % 3 ? 2 : 1,
        fairway: hole % 4 === 0 ? null : (hole + index) % 8 < 5 ? "hit" : "right", greenInRegulation: hole % 3 === 0, approachMiss: hole % 3 === 0 ? null : hole % 5 ? "short" : "left",
        penalties: hole % 9 === 0 ? 0 : null, customValues: { "first-putt": 3 + 3 * (hole % 6) }, note: "" }))
    };
  });
  const totals: AggregateRound = { ...rounds[0], id: "totals", startedAt: date(20), status: "complete", holes: [],
    aggregate: { holesPlayed: 9, strokes: 37, par: null, putts: 15, penalties: 0, greens: { hits: 6, recorded: 9 } } };
  const entries: JournalEntry[] = [{ id: "lesson", kind: "lesson", title: "Commit to the landing spot", body: "Choose the carry before looking at the pin.", roundId: null, practiceSessionId: null, tags: ["approach"], createdAt: date(20), updatedAt: date(20), date: date(20) }];
  const sessions: PracticeSession[] = [{ id: "practice-fixture", routineId: null, routineName: "Putting ladder", startedAt: date(19), completedAt: date(19), createdAt: date(19), updatedAt: date(19), notes: "Quiet hands on the longer putts.", routineSnapshot: DEFAULT_ROUTINES.find(({ id }) => id === "routine-putting-ladder"), routineSnapshotSource: "recorded", attempts: [
    { id: "one", drillId: "drill-putting-ladder", made: true, score: null, unit: "ft", value: 6, target: "6 ft", measurements: {}, note: "", createdAt: date(19) }
  ] }];
  if (includeDistances) sessions.push(...chartSamples.filter(({ id }) => id === "carry" || id === "wedges"));
  await page.goto("/#game");
  await expect(page.getByRole("heading", { name: "Trends", exact: true })).toBeVisible();
  await page.evaluate(async ({ rounds, totals, entries, sessions }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("pin-local");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(["rounds", "aggregateRounds", "journalEntries", "practiceSessions"], "readwrite");
      for (const round of rounds) transaction.objectStore("rounds").put(round);
      transaction.objectStore("aggregateRounds").put(totals);
      for (const entry of entries) transaction.objectStore("journalEntries").put(entry);
      for (const session of sessions) transaction.objectStore("practiceSessions").put(session);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, { rounds, totals, entries, sessions });
  await page.reload();
  await expect(page.getByRole("slider", { name: "Select Round on Chart" })).toHaveAttribute("max", "18");
}

test("filters rounds, scrubs to a source, and connects an annotation to the chart", async ({ page, context, isMobile }, info) => {
  if (info.project.metadata.standalone) await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await seed(page);
  const chart = page.getByRole("slider", { name: "Select Round on Chart" });
  const screenshotProject = /^(iPhone 15|Desktop Safari) (light|dark)$/.test(info.project.name);
  const imageName = info.project.name.toLowerCase().replaceAll(" ", "-");
  if (screenshotProject) await page.screenshot({ path: info.outputPath(`game-${imageName}.png`), animations: "disabled", scale: "css" });
  await page.getByText("Filters", { exact: true }).click();
  await page.getByRole("combobox", { name: "Course", exact: true }).selectOption("sandpiper dunes");
  await expect(chart).toHaveAttribute("max", "0");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByText("Filters", { exact: true }).click();
  if (isMobile) {
    const svg = page.locator(".chart-control .performance-chart");
    await svg.tap({ position: { x: 22, y: 48 } });
    await expect(page.getByRole("link", { name: "Open source round", exact: true })).toBeVisible();
  }
  await chart.press("Home");
  if (isMobile && await page.evaluate(() => !matchMedia("(any-hover: hover)").matches)) {
    const svg = page.locator(".chart-control .performance-chart");
    const plot = (await svg.boundingBox())!;
    await svg.dispatchEvent("pointermove", { pointerType: "mouse", clientX: plot.x + plot.width * .5, clientY: plot.y + 48 });
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await expect(chart).toHaveValue("0");
  await expect(page.getByRole("link", { name: "Open source round", exact: true })).toHaveAttribute("href", "#history?round=fixture-0&view=trends");
  if (isMobile) {
    const svg = page.locator(".chart-control .performance-chart");
    const plot = (await svg.boundingBox())!;
    await svg.dispatchEvent("click", { clientX: plot.x + plot.width * .75, clientY: plot.y + 48 });
    await expect(page.getByRole("link", { name: "Annotate round" })).toHaveAttribute("href", "#history?annotate=fixture-0");
  }
  if ((page.viewportSize()?.width ?? 0) >= 1120) {
    await expect(page.getByRole("link", { name: "Open source round" })).toBeVisible();
    if (screenshotProject) await page.screenshot({ path: info.outputPath(`source-${imageName}.png`), animations: "disabled", scale: "css" });
  }
  await page.getByRole("link", { name: "Annotate round" }).click();
  const composer = page.getByRole("dialog", { name: "Annotate round" });
  await composer.getByRole("textbox", { name: "Title", exact: true }).fill("Practice the low flight");
  await composer.getByRole("textbox", { name: "Note", exact: true }).fill("Start the ball at the center of the green.");
  await composer.getByRole("button", { name: "Save entry" }).click();
  await expect(composer).not.toBeVisible();
  if (screenshotProject) await page.screenshot({ path: info.outputPath(`journal-${imageName}.png`), animations: "disabled", scale: "css" });
  await page.getByRole("button", { name: "Entry type: All entries" }).click();
  await page.getByRole("dialog", { name: "Entry type" }).getByRole("button", { name: "Notes" }).click();
  await expect(page.getByRole("button", { name: /Practice the low flight/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Commit to the landing spot/ })).not.toBeVisible();
  await page.getByRole("link", { name: /^Scoring trend\b/ }).click();
  await chart.press("Home");
  await page.getByRole("link", { name: "Practice the low flight" }).click();
  const note = page.getByRole("dialog", { name: "Practice the low flight" });
  await expect(note).toContainText("Start the ball at the center of the green.");
  await expect(note.getByRole("link", { name: "Open source round" })).toHaveAttribute("href", "#history?round=fixture-0");
});

test("exposes measured breakdowns and opens a practice result from its source", async ({ page }) => {
  await seed(page);
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByText("Detailed breakdowns", { exact: true }).click();
  await expect(page.getByRole("heading", { name: /recorded approach misses finished short/ })).toBeVisible();
  await page.getByRole("button", { name: "Set as practice focus" }).click();
  await expect(page.getByRole("button", { name: "Practice focus set" })).toBeDisabled();
  await page.getByRole("group", { name: "Breakdown source" }).getByRole("button", { name: "Practice" }).click();
  await expect(page.getByRole("region", { name: "Practice putt distance" })).toContainText("1 / 1 made");
  await page.getByText("Source sessions · 1", { exact: true }).click();
  await page.getByRole("link", { name: /Putting ladder/ }).click();
  const source = page.getByRole("dialog", { name: "Putting ladder" });
  await expect(source).toContainText("Quiet hands on the longer putts.");
  await expect(source).toContainText("Success · 6 ft");
  await source.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("link", { name: /^Scoring trend\b/ }).click();
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByText("Detailed breakdowns", { exact: true }).click();
  await page.getByRole("button", { name: "Train this focus" }).click();
  await expect(page).toHaveURL(/#practice\?session=.+/);
});

test("opens dedicated analysis sections and jumps from the timeline to a lesson", async ({ page, context }, info) => {
  if (info.project.metadata.standalone) await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await page.goto("/#game");
  const sections = page.getByRole("navigation", { name: "Game sections" });
  await sections.getByRole("button", { name: "Putting" }).click();
  await expect(page.getByRole("region", { name: "Putting profile" })).toContainText("No putting ladders");
  await seed(page, true);
  const capture = async (name: string) => {
    if (info.project.metadata.screenshots) await page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled", scale: "css" });
  };
  await page.getByRole("button", { name: "More", exact: true }).click();
  const terrain = page.getByRole("button", { name: "Season terrain" });
  await expect(terrain).toHaveAttribute("aria-expanded", "false");
  await terrain.click();
  await expect(terrain).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("slider", { name: "Select Round on Chart" })).toHaveCount(2);
  await expect(page.getByRole("complementary", { name: "Terrain detail" }).getByRole("button", { name: "Open source round" })).toBeVisible();
  await page.getByRole("complementary", { name: "Terrain detail" }).scrollIntoViewIfNeeded();
  await capture("game-terrain");
  await terrain.click();
  await page.getByRole("button", { name: "Compared periods" }).click();
  await page.getByRole("button", { name: "Period data" }).click();
  await expect(page.getByRole("table", { name: "Period data" })).toBeVisible();
  await sections.getByRole("button", { name: "Putting" }).click();
  await expect(page.getByRole("region", { name: "Putting profile" })).toContainText("1 of 1");
  const practiceSources = page.getByRole("region", { name: "Putting profile" });
  await practiceSources.getByRole("button", { name: "Practice Sources" }).click();
  await expect(practiceSources.getByRole("link", { name: "Putting ladder" })).toHaveAttribute("href", "#history?session=practice-fixture");
  await page.getByRole("button", { name: "On course" }).click();
  await capture("game-putting");
  await sections.getByRole("button", { name: "Approach" }).click();
  await page.getByRole("group", { name: "Approach miss direction" }).getByRole("button", { name: /^Left/ }).click();
  await expect(page.getByRole("region", { name: "Miss compass" })).toContainText("Left ·");
  await capture("game-approach");
  await sections.getByRole("button", { name: "Distances" }).click();
  await page.getByRole("combobox", { name: "Compare with" }).selectOption("6i");
  const carry = page.getByRole("slider", { name: "Recorded Carry" });
  await carry.press("End");
  await expect(carry).toHaveAttribute("aria-valuetext", /\d+ yd/);
  await page.getByRole("button", { name: /^6i,/ }).dispatchEvent("pointerover", { pointerType: "mouse" });
  await expect(carry).toHaveAttribute("aria-valuetext", "235 yd");
  await expect(page.locator(".viz-carry-cursor")).toBeVisible();
  await expect(page.getByRole("region", { name: "Wedge matrix" })).toContainText("8 of 9");
  await capture("game-distances");
  await sections.getByRole("button", { name: "Practice" }).click();
  await expect(page.getByRole("region", { name: "Practice to course" })).toContainText("No causal comparison");
  await capture("game-practice");
  await page.goto("/#courses");
  await page.getByText("Course memory", { exact: true }).click();
  await expect(page.getByLabel("Course layout")).toContainText("Laurel Ridge");
  await capture("courses-memory");
  await page.goto("/#journal");
  await page.getByText("More", { exact: true }).click();
  const views = page.getByRole("group", { name: "History views" });
  await views.getByRole("button", { name: "Activity chart" }).click();
  const scrubber = page.getByRole("slider", { name: "Select activity" });
  await scrubber.press("Home");
  await expect(scrubber).toHaveValue("0");
  await capture("journal-timeline");
  await page.getByLabel("Activity type").selectOption("lesson");
  await page.getByRole("button", { name: "Open source record" }).click();
  await expect(page.getByRole("dialog", { name: "Commit to the landing spot" })).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await views.getByRole("button", { name: "Golf year" }).click();
  await expect(page.getByRole("region", { name: "Golf year" })).toContainText("19 rounds and 3 practice sessions");
  await capture("journal-year");
});

test("downloads a Course Passport and Round Receipt with explicit privacy choices", async ({ page, context }, info) => {
  if (info.project.metadata.standalone) await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await seed(page, true);
  const capture = async (name: string) => {
    if (info.project.metadata.screenshots) await page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled", scale: "css" });
  };
  await page.goto("/#journal");
  await page.getByText("More", { exact: true }).click();
  await page.getByRole("group", { name: "History views" }).getByRole("button", { name: "Golf year" }).click();
  const start = Date.now();
  await page.locator("summary").filter({ hasText: /^Course Passport$/ }).click();
  const passport = page.getByRole("img", { name: "Course Passport preview" });
  await expect(passport).toContainText("Course 1");
  await expect(passport).not.toContainText("Laurel Ridge");
  await page.getByRole("checkbox", { name: "Course Names" }).check();
  await expect(passport).toContainText("Laurel Ridge");
  await passport.scrollIntoViewIfNeeded();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download Course Passport" }).click()]);
  expect(download.suggestedFilename()).toBe("pin-course-passport.png");
  expect(await download.failure()).toBeNull();
  if (info.project.metadata.screenshots) console.log(`Passport reveal → names → download: 3 actions / ${Date.now() - start}ms`);
  await passport.scrollIntoViewIfNeeded();
  await capture("course-passport");

  await page.goto("/#history?round=fixture-17");
  const review = page.locator(".play-review__more");
  await review.getByText("More", { exact: true }).click();
  await review.getByText("Round signature", { exact: true }).click();
  const signature = review.getByRole("slider", { name: "Select signature hole" });
  await signature.press("Home");
  await expect(signature).toHaveValue("1");
  const receiptStart = Date.now();
  await review.locator("summary").filter({ hasText: /^Round Receipt$/ }).click();
  const receipt = review.getByRole("img", { name: "Round Receipt preview" });
  await expect(receipt).toContainText("9/9 Holes Scored");
  await expect(receipt).not.toContainText("Sandpiper Dunes");
  await review.getByRole("checkbox", { name: "Course Name", exact: true }).check();
  await expect(receipt).toContainText("Sandpiper Dunes");
  await review.getByRole("checkbox", { name: /Signature \(/ }).check();
  const [receiptFile] = await Promise.all([page.waitForEvent("download"), review.getByRole("button", { name: "Download Round Receipt" }).click()]);
  expect(receiptFile.suggestedFilename()).toBe("pin-round-receipt.png");
  expect(await receiptFile.failure()).toBeNull();
  if (info.project.metadata.screenshots) console.log(`Receipt reveal → course name → signature → download: 4 actions / ${Date.now() - receiptStart}ms`);
  await receipt.scrollIntoViewIfNeeded();
  await capture("round-receipt");
});
