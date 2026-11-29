import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

function savedPracticeSetup(page: import("@playwright/test").Page) {
  return page.evaluate(() => new Promise<{ practiceTime?: number; practiceFacility?: string }>((resolve, reject) => {
    const open = indexedDB.open("pin-local");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const read = db.transaction("preferences").objectStore("preferences").get("player");
      read.onsuccess = () => { db.close(); resolve(read.result?.filters ?? {}); };
      read.onerror = () => { db.close(); reject(read.error); };
    };
  }));
}

async function practiceSessions(page: import("@playwright/test").Page) {
  return page.evaluate(() => new Promise<import("../../../domain/types").PracticeSession[]>((resolve, reject) => {
    const open = indexedDB.open("pin-local");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const read = db.transaction("practiceSessions").objectStore("practiceSessions").getAll();
      read.onsuccess = () => { db.close(); resolve(read.result); };
      read.onerror = () => { db.close(); reject(read.error); };
    };
  }));
}

test("compiled practice remembers setup, allows plan editing and can skip a drill", async ({ page }) => {
  await page.goto("/#practice");
  const time = page.getByRole("group", { name: "Practice time in minutes" });
  const facility = page.getByRole("combobox", { name: "Facility", exact: true });
  await time.getByRole("button", { name: "20", exact: true }).click();
  await facility.selectOption("full");
  await expect.poll(() => savedPracticeSetup(page)).toMatchObject({ practiceTime: 20, practiceFacility: "full" });
  await page.reload();
  await expect(time.getByRole("button", { name: "20", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(facility).toHaveValue("full");
  await expect(page.getByText("15 of 20 min in drills", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Practice Session", exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Session timeline" })).toBeVisible();
  await page.getByText("Session settings", { exact: true }).click();
  await expect(page.getByRole("list").filter({ hasText: /holed at each distance/ })).toContainText("Lag putting");
  await page.getByRole("button", { name: "Edit Plan" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Green Session");
  await page.getByRole("button", { name: "Use Plan" }).click();
  await page.getByRole("button", { name: "Start practice", exact: true }).click();
  const runner = page.getByRole("dialog", { name: "Green Session" });
  await expect(runner).toBeVisible();
  await runner.getByRole("button", { name: "Skip drill" }).click();
  await expect(runner.getByText("Drill 2 of 2 · Lag putting")).toBeVisible();
});

test("benchmark freezes the setup when repeated", async ({ page }) => {
  await page.goto("/#practice");
  await page.getByRole("button", { name: "Benchmarks", exact: true }).click();
  const setup = page.getByRole("dialog", { name: "Benchmarks" });
  await setup.getByLabel("Protocol").selectOption("wedge-matrix");
  await expect(setup.getByLabel("Surface").locator("option")).toHaveText(["Outdoor · Turf", "Outdoor · Mat", "Indoor · Mat"]);
  await setup.getByLabel("Protocol").selectOption("putting-ladder");
  await expect(setup.getByLabel("Surface").locator("option")).toHaveText(["Outdoor · Putting Green", "Indoor · Putting Surface"]);
  await setup.getByLabel("Setup Name").fill("Practice Green with My Ball");
  await setup.getByRole("button", { name: "Start Benchmark" }).click();
  const runner = page.getByRole("dialog", { name: "Putting ladder Benchmark" });
  await expect(runner.getByText(/Practice Green with My Ball/)).toBeVisible();
  await runner.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Repeat", exact: true }).click();
  await expect(runner.getByText(/Practice Green with My Ball/)).toBeVisible();
});

test("course page opens modeled rehearsal with immediate range controls; unmapped courses still work", async ({ page }) => {
  await page.goto("/#yardage?course=relation-3570691");
  await expect(page.getByRole("heading", { name: "Stanford University Golf Course" })).toBeVisible();
  const entry = page.getByRole("link", { name: "Course Rehearsal", exact: true });
  await expect(entry).toBeInViewport();
  await entry.click();
  await expect(page.getByRole("heading", { name: "Course Rehearsal" })).toBeVisible();
  const choices = page.getByRole("list", { name: "Modeled Targets" });
  await expect(page.getByRole("link", { name: /Hole \d+ Map Source/ })).toBeVisible();
  await expect(choices.getByRole("button").first()).toHaveText(/Hole \d+\s*Approach\s*\d+ yd/);
  await expect(page.getByText("Modeled Target.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start Rehearsal" }).click();
  const runner = page.getByRole("dialog", { name: "Stanford University Golf Course Rehearsal" });
  await expect(runner.getByText("Modeled Target.")).toBeVisible();
  const compass = runner.getByRole("group", { name: "Where did it finish?" });
  const hit = compass.getByRole("button", { name: "Hit", exact: true });
  await expect(compass).toHaveCSS("display", "grid");
  await expect(compass.getByRole("button")).toHaveCount(9);
  await expect(runner.getByRole("list", { name: "0 hits from 0 shots" })).toHaveCSS("list-style-type", "none");
  const bounds = await hit.boundingBox();
  expect(Math.min(bounds?.width ?? 0, bounds?.height ?? 0)).toBeGreaterThanOrEqual(44);
  const axe = await new AxeBuilder({ page }).include(".ps-runner").withRules(["color-contrast"]).analyze();
  expect(axe.violations).toEqual([]);

  const left = compass.getByRole("button", { name: "Left", exact: true });
  await left.focus();
  await expect(left).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(runner.getByRole("status")).toHaveText("Saved");
  const [firstSession] = await practiceSessions(page);
  expect(firstSession.attempts).toMatchObject([{ made: false, value: null, measurements: { direction: "left" } }]);
  await runner.getByRole("button", { name: "Pause practice" }).click();
  await page.getByRole("button", { name: "Resume practice" }).click();
  await expect(runner.getByText("Shot 2 of", { exact: false })).toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open("pin-local");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const date = new Date().toISOString();
      const transaction = db.transaction("courses", "readwrite");
      transaction.objectStore("courses").put({ id: "rehearsal-test-course", name: "Unmapped Test Course",
        normalizedName: "unmapped test course", location: "", tees: [], createdAt: date, updatedAt: date });
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
    };
  }));
  await page.goto("/#yardage?view=rehearsal");
  await page.reload();
  await page.getByLabel("Course", { exact: true }).selectOption({ label: "Unmapped Test Course (Saved)" });
  await expect(page.getByText(/Start a generic range session/)).toBeVisible();
  await page.getByRole("button", { name: "Start Rehearsal" }).click();
  await expect(page.getByText("Generic Range Targets", { exact: true })).toBeVisible();
});

test("rehearsal uses a verified tee from the course catalog", async ({ page }) => {
  await page.goto("/#yardage?course=way-23631855&view=rehearsal");
  await page.locator(".rehearsal-settings summary").click();
  const tees = page.getByLabel("Tee", { exact: true });
  await expect(tees.getByRole("option", { name: "Black", exact: true })).toBeAttached();
  await tees.selectOption({ label: "Black" });
  await expect(page.getByText(/Verified Scorecard/)).toBeVisible();
});

test("starting from Focus uses the saved time and available facility", async ({ page }) => {
  await page.goto("/#practice");
  await page.getByRole("group", { name: "Practice time in minutes" }).getByRole("button", { name: "10", exact: true }).click();
  const facility = page.getByRole("combobox", { name: "Facility", exact: true });
  await facility.selectOption("range");
  await expect.poll(() => savedPracticeSetup(page)).toMatchObject({ practiceTime: 10, practiceFacility: "range" });
  await facility.selectOption("green");
  await expect.poll(() => savedPracticeSetup(page)).toMatchObject({ practiceTime: 10, practiceFacility: "green" });
  await page.getByRole("link", { name: "Set Goal" }).click();
  await page.getByRole("button", { name: /Hit more greens/ }).click();
  await page.getByRole("dialog", { name: "Hit more greens" }).getByRole("button", { name: "Start focus" }).click();
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.getByRole("dialog", { name: "Putting ladder" })).toBeVisible();
  const [session] = await practiceSessions(page);
  expect(session.focus).toBeNull();
  expect(session.routineSnapshot?.drills.map(({ kind, settings }) => [kind, settings.plannedMinutes])).toEqual([["putting-ladder", 8]]);
});

test("Tournament Mode suppresses generated practice and rehearsal", async ({ page }) => {
  await page.goto("/#practice");
  await expect(page.getByRole("button", { name: "Start practice" })).toBeVisible();
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("pin-local");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const transaction = db.transaction("rounds", "readwrite");
        transaction.objectStore("rounds").put({ id: "tournament-fixture", startedAt: "2026-03-01", status: "in-progress",
          tournamentMode: true, classification: "tournament", holes: [], courseName: "Tournament Fixture" });
        transaction.oncomplete = () => { db.close(); resolve(); };
        transaction.onerror = () => { db.close(); reject(transaction.error); };
      };
    });
  });
  await page.reload();
  await expect(page.getByText("Practice planning is paused in Tournament Mode.")).toBeVisible();
  await page.goto("/#yardage?view=rehearsal&course=relation-3570691");
  await expect(page.getByText("Rehearsal is paused in Tournament Mode.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start Rehearsal" })).toHaveCount(0);
});
