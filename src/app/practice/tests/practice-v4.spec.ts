import { expect, test } from "@playwright/test";

test("compiled practice remembers setup, allows plan editing and can skip a drill", async ({ page }) => {
  await page.goto("/#practice");
  await page.getByRole("radio", { name: "20 min", exact: true }).check();
  await page.getByRole("radio", { name: "Full Facility", exact: true }).check();
  await page.reload();
  await expect(page.getByRole("radio", { name: "20 min", exact: true })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Full Facility", exact: true })).toBeChecked();
  await page.getByText("Practice Session", { exact: true }).click();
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
  await page.getByRole("link", { name: "Course Rehearsal", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Course Rehearsal" })).toBeVisible();
  const choices = page.getByRole("list", { name: "Modeled Targets" });
  await expect(choices.getByRole("button").first()).toHaveText(/Hole \d+\s*Approach\s*\d+ yd/);
  await expect(page.getByText("Modeled Target.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start Rehearsal" }).click();
  const runner = page.getByRole("dialog", { name: "Stanford University Golf Course Rehearsal" });
  await expect(runner.getByText("Modeled Target.")).toBeVisible();
  await runner.getByRole("button", { name: "Hit", exact: true }).click();
  await expect(runner.getByRole("status")).toHaveText("Saved");
  await runner.getByRole("button", { name: "Pause practice" }).click();
  await page.getByRole("button", { name: "Resume practice" }).click();
  await expect(runner.getByText("Shot 2 of", { exact: false })).toBeVisible();
  await page.goto("/#yardage?view=rehearsal");
  await page.getByLabel("Course", { exact: true }).selectOption({ label: "Golden Gate Park Golf Course" });
  await expect(page.getByText(/Start a generic range session/)).toBeVisible();
  await page.getByRole("button", { name: "Start Rehearsal" }).click();
  await expect(page.getByText("Generic Range Targets", { exact: true })).toBeVisible();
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
