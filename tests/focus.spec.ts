import { expect, test, type Page, type TestInfo } from "@playwright/test";
import type { BackupPayload, Round } from "../src/domain/types";

const privateCourse = "Private Pines";
const privateNote = "SECRET private round notes";

test.beforeEach(async ({ context }, info) => {
  if (!info.project.metadata.standalone) return;
  await context.addInitScript(() => {
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const result = match(query);
      if (query === "(display-mode: standalone)") Object.defineProperty(result, "matches", { value: true });
      return result;
    };
  });
});

function roundsForFocus(): Round[] {
  return [1, 1, 2, 1, 2, 1, 2].map((threePutts, index) => {
    const date = new Date(Date.UTC(2025, 5, index + 1, 12)).toISOString();
    return {
      id: `focus-round-${index + 1}`, courseId: null, courseName: privateCourse, teeId: null, teeName: "",
      holeCount: 18, startedAt: date, completedAt: date, status: "complete", classification: "casual", tournamentMode: false,
      templateId: "essential", templateName: "Essential", templateFields: [], notes: privateNote, tags: [],
      createdAt: date, updatedAt: date,
      holes: Array.from({ length: 18 }, (_, i) => ({
        number: i + 1, par: 4, score: i < threePutts ? 5 : 4, yardage: null, played: true, putts: i < threePutts ? 3 : 2,
        penalties: null, fairway: null, greenInRegulation: null, approachMiss: null, customValues: {}, note: ""
      }))
    };
  });
}

async function seed(page: Page, tournament = false, live = false) {
  const rounds = roundsForFocus();
  if (live) rounds.push({ ...rounds[6], id: "live-round", status: "in-progress", completedAt: null, startedAt: "2025-07-01T11:00:00.000Z",
    holes: rounds[6].holes.map((hole) => ({ ...hole, score: null, putts: null })) });
  const exportedAt = "2025-07-01T12:00:00.000Z";
  if (tournament) rounds.push({
    ...rounds[6], id: "tournament-round", status: "in-progress", classification: "tournament", tournamentMode: true,
    completedAt: null, startedAt: exportedAt, updatedAt: exportedAt
  });
  const backup: BackupPayload = {
    format: "pin-local-backup", version: 2, exportedAt,
    data: {
      rounds, aggregateRounds: [], courses: [], templates: [], routines: [], practiceSessions: [], journalEntries: [], preferences: [],
      settings: tournament ? [{ key: "pin.focus", updatedAt: exportedAt, value: JSON.stringify({
        version: 1, active: { goalId: "three-putts", startedAt: exportedAt, target: null, note: "" }, history: [], dismissedSuggestions: []
      }) }] : []
    }
  };
  await page.goto("/#settings");
  await page.getByText("Data", { exact: true }).click();
  await page.getByRole("button", { name: "Backup & restore" }).click();
  const dialog = page.getByRole("dialog", { name: "Backup & restore" });
  await dialog.getByLabel("Pin JSON Backup").setInputFiles({
    name: "focus.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup))
  });
  await dialog.getByRole("button", { name: "Replace Local Data with Backup" }).click();
  await expect(page.getByRole("status").getByText("Backup restored.")).toBeVisible();
  await page.goto("/#focus");
}

async function capture(page: Page, info: TestInfo, state: "goals" | "active" | "own" | "recorder" | "practice-settings" | "own-editor") {
  const dir = process.env.PIN_FOCUS_SCREENSHOTS;
  const resolution = info.project.name.startsWith("iPhone 15 ") ? "390x844"
    : info.project.name.startsWith("Desktop Safari ") ? "1440x950" : null;
  const theme = info.project.name.endsWith("dark") ? "dark" : "light";
  if (dir && resolution && !info.project.metadata.standalone) {
    await page.screenshot({ path: `${dir}/${state}-${resolution}-${theme}.png`, animations: "disabled", scale: "css" });
  }
}

async function startFocus(page: Page) {
  await page.getByRole("region", { name: "Fewer three-putts" }).getByRole("button", { name: "Start focus" }).click();
  const dialog = page.getByRole("dialog", { name: "Fewer three-putts" });
  await expect(dialog.getByText("1 per 18 holes")).toBeVisible();
  await dialog.getByRole("button", { name: "Start focus" }).click();
  await expect(page.getByRole("heading", { name: "Fewer three-putts" })).toBeVisible();
}

test("starts a suggested focus, opens its practice session, and completes it", async ({ page }, info) => {
  await seed(page);
  await page.goto("/#practice");
  await page.getByRole("link", { name: "Set goal" }).click();
  const recommendation = page.getByRole("region", { name: "Fewer three-putts" });
  const mobile = (page.viewportSize()?.width ?? 0) <= 720;
  await expect(recommendation).toContainText("Gap to your better rounds: 0.6 strokes per 18.");
  await expect(recommendation.getByRole("list", { name: "Evidence" })).toBeHidden();
  await recommendation.getByText("Evidence and options", { exact: true }).click();
  await expect(recommendation.getByRole("list", { name: "Evidence" })).toContainText("Recent 1.6 per 18 · 90 holes");
  await expect(recommendation.getByRole("list", { name: "Evidence" })).toContainText("Your better rounds 1.0 per 18");
  await expect(recommendation).toContainText("Practice lag putting");
  await expect(page.getByRole("region")).toHaveCount(1);
  if (mobile) {
    const title = (await page.getByRole("heading", { name: "Focus", exact: true }).boundingBox())!;
    const settings = (await page.getByRole("link", { name: "Settings", exact: true }).boundingBox())!;
    expect(title.x + title.width).toBeLessThan(settings.x);
  }
  await capture(page, info, "goals");
  const startAt = performance.now();
  await startFocus(page);
  console.log(`FOCUS_TIME ${info.project.name} start 2 ${((performance.now() - startAt) / 1000).toFixed(2)}s`);
  const reading = page.getByRole("region", { name: "Focus readings" });
  await expect(reading).toContainText("Baseline");
  await expect(reading).toContainText("1 per 18 holes");
  await expect(reading).toContainText("1.6");
  await expect(reading).toContainText("Last 5 rounds · 90 recorded holes");
  await expect(page.getByRole("slider")).toBeVisible();
  await expect(page.getByRole("region", { name: "Trend" }).locator(".chart-raw-points circle")).toHaveCount(7);
  await capture(page, info, "active");
  const scenario = page.locator(".focus-scenario");
  const summary = scenario.locator("summary");
  const chevron = summary.locator("svg");
  await expect(chevron).toHaveCSS("transform", "none");
  await summary.click();
  await expect(scenario.getByText("Each three-putt avoided saves exactly one stroke.")).toBeVisible();
  await expect(chevron).toHaveCSS("transform", "matrix(0, 1, -1, 0, 0, 0)");
  await summary.click();
  if (mobile) {
    const more = (await page.getByRole("button", { name: "More", exact: true }).boundingBox())!;
    const settings = (await page.getByRole("link", { name: "Settings", exact: true }).boundingBox())!;
    expect(settings.x - (more.x + more.width)).toBeGreaterThan(44);
    for (const name of ["Add to scorecard", "Not now"]) {
      expect((await page.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const dock = (await page.locator(".focus-practice-action").boundingBox())!;
    expect(dock.x).toBe(0);
    expect(dock.width).toBe(page.viewportSize()?.width);
  }
  if ((page.viewportSize()?.width ?? 0) >= 1200) {
    const inspector = page.getByRole("complementary", { name: "Focus source record inspector" });
    await expect(inspector.getByRole("link", { name: "Open record" })).toHaveAttribute("href", "#history?round=focus-round-7");
    await page.keyboard.press("ArrowLeft");
    await expect(inspector.getByRole("link", { name: "Open record" })).toHaveAttribute("href", "#history?round=focus-round-6");
    await page.getByRole("slider").press("Home");
    await expect(inspector.getByRole("link", { name: "Open record" })).toHaveAttribute("href", "#history?round=focus-round-1");
  }
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page).toHaveURL(/#practice\?session=[\w-]+$/);
  await expect(page.getByRole("heading", { name: "Fewer three-putts practice" })).toBeVisible();
  await page.goto("/#practice");
  await expect(page.getByRole("button", { name: "Resume practice" })).toBeAttached();
  await page.goto("/#focus");
  if (mobile) {
    const action = (await page.getByRole("button", { name: "Start practice" }).boundingBox())!;
    expect(action.y + action.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(async () => {
      const lastRow = (await page.getByRole("button", { name: "Ask ChatGPT", exact: true }).boundingBox())!;
      const dock = (await page.locator(".focus-practice-action").boundingBox())!;
      return dock.y - (lastRow.y + lastRow.height);
    }).toBeGreaterThan(0);
  }
  await page.getByRole("button", { name: "More", exact: true }).click();
  const actions = page.getByRole("dialog", { name: "Focus actions" });
  await actions.getByRole("button", { name: "Customize target" }).click();
  const target = page.getByRole("dialog", { name: "Customize target" });
  await target.getByRole("spinbutton", { name: "Target" }).fill("0");
  await target.getByRole("button", { name: "Save target" }).click();
  await expect(page.getByText("Gap to your target: 1.6 strokes per 18.")).toBeVisible();
  await page.getByRole("button", { name: "More", exact: true }).click();
  await actions.getByRole("button", { name: "Mark complete" }).click();
  await expect(actions.getByText("Mark this focus complete?")).toBeVisible();
  await actions.getByRole("button", { name: "Mark complete" }).click();
  await expect(page.getByRole("heading", { name: "Focus", exact: true })).toBeVisible();
});

test("requires scorecard approval and shares only the chosen Ask ChatGPT context", async ({ browserName, context, page }) => {
  await seed(page);
  await startFocus(page);
  const scorecard = page.getByRole("group", { name: "Temporary scorecard tracking" });
  await expect(scorecard.getByText("Track first putt distance", { exact: true })).toBeVisible();
  await expect(scorecard.getByText("Review after 5 rounds. Retire anytime.")).toBeVisible();
  await expect(scorecard.getByText("Active on the scorecard")).toHaveCount(0);
  await page.reload();
  await expect(scorecard.getByText("Track first putt distance", { exact: true })).toBeVisible();
  await scorecard.getByRole("button", { name: "Add to scorecard" }).click();
  await expect(scorecard.getByText("Active on the scorecard")).toBeVisible();
  await expect(scorecard.getByText("Track first putt distance", { exact: true })).toHaveCount(0);

  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.evaluate(() => { window.open = (url) => {
      document.documentElement.dataset.openedChatGpt = String(url);
      return null;
    }; });
  }
  await page.getByRole("button", { name: "Ask ChatGPT", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Ask ChatGPT" });
  await dialog.getByRole("button", { name: "Which statistics should I start tracking?" }).click();
  const preview = dialog.getByRole("textbox", { name: "Context preview" });
  const text = await preview.inputValue();
  expect(text).toContain("First putt distance coverage");
  expect(text).not.toContain(privateCourse);
  expect(text).not.toContain(privateNote);
  expect(text).not.toContain("focus-round-");
  const copy = dialog.getByRole("button", { name: "Copy and open ChatGPT" });
  await expect(copy).toBeVisible();
  if (browserName === "chromium") {
    await copy.click();
    await expect(dialog.getByRole("status")).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
    await expect(page.locator("html")).toHaveAttribute("data-opened-chat-gpt", "https://chatgpt.com/");
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new DOMException("Clipboard unavailable", "NotAllowedError"));
      delete document.documentElement.dataset.openedChatGpt;
    });
    await copy.click();
    await expect(dialog.getByRole("status")).toHaveText("Copy the selected text, then open ChatGPT.");
    expect(await preview.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(text);
    await expect(page.locator("html")).not.toHaveAttribute("data-opened-chat-gpt", "https://chatgpt.com/");
  }
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await scorecard.getByRole("button", { name: "Retire" }).click();
  await expect(scorecard.getByText("Retired · past entries kept")).toBeVisible();
});

test("lists selectable goals without claiming weaknesses when history is empty", async ({ page }) => {
  await page.goto("/#practice");
  await page.getByRole("link", { name: "Set goal" }).click();
  const goals = page.getByRole("list", { name: "Choose a goal" });
  await expect(goals.getByRole("listitem")).toHaveCount(7);
  await expect(goals.getByText("Not enough records yet")).toHaveCount(7);
  await expect(page.getByRole("heading", { name: "Suggested from your records" })).toHaveCount(0);
  await goals.getByRole("button", { name: /Fewer three-putts/ }).click();
  const dialog = page.getByRole("dialog", { name: "Fewer three-putts" });
  await expect(dialog.getByText("No baseline yet")).toBeVisible();
  await dialog.getByRole("spinbutton", { name: "Target" }).fill("0");
  await dialog.getByRole("button", { name: "Start focus" }).click();
  await expect(page.getByRole("region", { name: "Focus readings" }).getByText("Not recorded", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("slider")).toHaveCount(0);
});

test("pauses all Focus and Ask features while recording a tournament", async ({ page }) => {
  await seed(page, true);
  await expect(page.getByText("Focus paused during tournament play.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Focus readings" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ask ChatGPT" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Suggested from your records" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add to scorecard" })).toHaveCount(0);
  const resume = page.getByRole("link", { name: "Back to round" });
  await expect(resume).toHaveAttribute("href", "#record?round=tournament-round");
  await resume.click();
  await expect(page.getByRole("dialog", { name: "Record round" })).toBeVisible();
});

test("dismisses the recommendation, writes an own focus, and sets practice time", async ({ page }, info) => {
  await seed(page);
  const recommendation = page.getByRole("region", { name: "Fewer three-putts" });
  const start = recommendation.getByRole("button", { name: "Start focus" });
  const options = recommendation.getByText("Evidence and options", { exact: true });
  await expect(start).toBeVisible();
  await expect(recommendation.getByRole("button", { name: "Choose another" })).toBeHidden();
  await options.click();
  const practiceAt = performance.now();
  await recommendation.getByRole("button", { name: "Edit practice" }).click();
  const sheet = page.getByRole("dialog", { name: "Practice time" });
  if ((page.viewportSize()?.width ?? 0) >= 1120) await expect.poll(async () => (await sheet.boundingBox())?.y ?? Infinity).toBeLessThan(150);
  await sheet.getByRole("button", { name: "15 min" }).click();
  await sheet.getByRole("checkbox", { name: "Putting green" }).uncheck();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(recommendation.getByText("Needs: putting green")).toBeVisible();
  await expect(recommendation.getByText("15 min · putting green")).toHaveCount(0);
  console.log(`FOCUS_TIME ${info.project.name} practice-settings 4 ${((performance.now() - practiceAt) / 1000).toFixed(2)}s`);
  await recommendation.getByRole("button", { name: "Edit practice" }).click();
  await expect(sheet.getByRole("button", { name: "15 min" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("checkbox", { name: "Putting green" })).not.toBeChecked();
  await capture(page, info, "practice-settings");
  await sheet.getByRole("button", { name: "Close dialog" }).click();
  await recommendation.getByRole("button", { name: "Not now" }).click();
  await expect(recommendation).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Choose a goal" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Choose a goal" }).getByRole("button").first()).toBeFocused();
  await page.getByRole("button", { name: "Restore suggestions" }).click();
  await expect(recommendation).toBeVisible();
  await options.click();
  await recommendation.getByRole("button", { name: "Choose another" }).click();
  await page.getByRole("dialog", { name: "Choose a focus" }).getByRole("button", { name: "Write your own focus" }).click();
  const own = page.getByRole("dialog", { name: "Your own focus" });
  await capture(page, info, "own-editor");
  await own.getByRole("textbox", { name: "Your focus" }).fill("Commit to every putt");
  await own.getByRole("button", { name: "Set focus" }).click();
  const ownFocus = page.getByRole("region", { name: "Commit to every putt" });
  await expect(ownFocus.getByRole("heading")).toHaveText("Commit to every putt");
  await page.reload();
  await expect(ownFocus).toBeVisible();
  await capture(page, info, "own");
  await ownFocus.getByRole("button", { name: "End focus" }).click();
  await page.getByRole("dialog", { name: "Focus actions" }).getByRole("button", { name: "End focus" }).click();
  await expect(recommendation).toBeVisible();
});

test("shows an approved temporary measurement in the recorder and saves it", async ({ page }, info) => {
  await seed(page, false, true);
  await startFocus(page);
  const scorecard = page.getByRole("group", { name: "Temporary scorecard tracking" });
  const approvalAt = performance.now();
  await scorecard.getByRole("button", { name: "Add to scorecard" }).click();
  await expect(scorecard.getByText("Active on the scorecard")).toBeVisible();
  await page.goto("/#record?round=live-round");
  const recorder = page.getByRole("dialog", { name: "Record round" });
  await expect(recorder).toBeVisible();
  await recorder.getByRole("button", { name: "More", exact: true }).click();
  const field = page.getByRole("spinbutton", { name: /First putt distance/ });
  await expect(field).toBeVisible();
  await field.fill("18");
  console.log(`FOCUS_TIME ${info.project.name} approval-to-entry 4 ${((performance.now() - approvalAt) / 1000).toFixed(2)}s`);
  await capture(page, info, "recorder");
  await expect.poll(() => page.evaluate(() => new Promise<unknown>((resolve) => {
    const request = indexedDB.open("pin-local");
    request.onsuccess = () => {
      const get = request.result.transaction("rounds").objectStore("rounds").get("live-round");
      get.onsuccess = () => resolve(get.result.holes[0].customValues["first-putt-distance"]);
    };
  }))).toBe(18);
  await page.goto("/#focus");
  await scorecard.getByRole("button", { name: "Retire" }).click();
  await expect(scorecard.getByText("Retired · past entries kept")).toBeVisible();
  await scorecard.getByRole("button", { name: "Reactivate" }).click();
  await expect(scorecard.getByText("Active on the scorecard")).toBeVisible();
  await page.goto("/#record?round=live-round");
  await recorder.getByRole("button", { name: "More", exact: true }).click();
  await expect(field).toHaveValue("18");
});
