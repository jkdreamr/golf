import { expect, test } from "@playwright/test";

test("Home opens import directly and demo never becomes personal history", async ({ page }, info) => {
  test.skip(Boolean(info.project.metadata.standalone));
  await page.goto("/#home");
  const main = page.getByRole("main");
  await expect(main.getByRole("button", { name: "Start round", exact: true })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Your next round" })).toBeVisible();
  await expect(main.getByRole("group", { name: "Record on the course" })).toHaveCount(0);
  await expect(main.getByRole("heading", { name: "Last round" })).toBeVisible();
  if (await page.evaluate(() => /iPhone/.test(navigator.userAgent))) {
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByText("This device", { exact: true }).click();
    await main.getByRole("button", { name: /^Install Pin/ }).click();
    const guide = page.getByRole("dialog", { name: "Install Pin" });
    await expect(guide.getByText("Add to Home Screen", { exact: true })).toBeVisible();
    await guide.getByRole("button", { name: "Close dialog" }).click();
    await page.getByRole("link", { name: "Play", exact: true }).click();
  }
  await main.getByText("More", { exact: true }).click();
  await main.getByRole("link", { name: "Import", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Import" }).getByLabel("CSV or XLSX File")).toBeVisible();
  await page.goBack();
  await expect(main.getByRole("heading", { name: "Play" })).toBeVisible();
  if (!(await main.getByRole("link", { name: "View demo" }).isVisible())) await main.getByText("More", { exact: true }).click();
  await main.getByRole("link", { name: "View demo" }).click();
  await expect(main.getByRole("heading", { name: "Demo" })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Play", exact: true }).click();
  await expect(main.getByRole("heading", { name: "Last round" })).toBeVisible();
});

test("Mobile workspace restores Settings scroll after navigating back", async ({ page }, info) => {
  test.skip(Boolean(info.project.metadata.standalone) || (page.viewportSize()?.width ?? 0) > 720);
  await page.goto("/#data");
  for (const title of ["Preferences", "Recording", "Data", "This device"]) await page.getByText(title, { exact: true }).click();
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const before = await page.evaluate(() => window.scrollY);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Play", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Play" })).toBeVisible();
  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
});

test("Practice remembers favorites and resumes across destinations", async ({ page }, info) => {
  test.skip(Boolean(info.project.metadata.standalone));
  await page.goto("/#data");
  await page.getByText("Preferences", { exact: true }).click();
  await page.getByRole("button", { name: /^Favorite routines/ }).click();
  const favorites = page.getByRole("dialog", { name: "Favorite routines" });
  const putting = favorites.getByRole("checkbox", { name: "Putting ladder" });
  await putting.click();
  await expect(putting).toBeChecked();
  await expect(putting).toBeEnabled();
  await favorites.getByRole("button", { name: "Close dialog" }).click();
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("link", { name: "Practice", exact: true }).click();
  const recommended = page.getByRole("region", { name: "Recommended practice" });
  await expect(recommended).toContainText("Putting ladder");
  await recommended.getByRole("button", { name: "Start practice" }).click();
  const session = page.getByRole("dialog", { name: "Putting ladder" });
  await session.getByRole("button", { name: "Made", exact: true }).click();
  await session.getByRole("button", { name: "Pause practice" }).click();
  await navigation.getByRole("link", { name: "Play", exact: true }).click();
  await navigation.getByRole("link", { name: "Practice", exact: true }).click();
  const player = page.getByRole("button", { name: "Resume practice" });
  await expect(player).toBeInViewport();
  await player.click();
  await expect(session.getByRole("button", { name: /^Undo.*3 ft · made/ })).toBeEnabled();
  await session.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await navigation.getByRole("link", { name: "Play", exact: true }).click();
  await navigation.getByRole("link", { name: "Game" }).click();
  await page.getByRole("navigation", { name: "Game sections" }).getByRole("button", { name: "History" }).click();
  const result = page.getByRole("button", { name: /Putting ladder/ });
  await expect(result).toContainText("1 attempt");
  await result.click();
  await expect(page.getByRole("dialog", { name: "Putting ladder" })).toBeVisible();
});

test.describe("Launch appearance", () => {
  test.use({ serviceWorkers: "block" });

  test("Saved appearance is present before the application bundle mounts", async ({ page }, info) => {
    test.skip(Boolean(info.project.metadata.standalone));
    await page.goto("/#data");
    await page.getByRole("group", { name: "Appearance" }).getByRole("button", { name: "Dark", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.route("**/assets/index-*.js", (route) => route.abort());
    await page.goto("/?launch#home");
    await expect(page.locator("#launch-mark")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#000000");
  });
});

test("Home shows a partial round without implying a full scorecard", async ({ page }, info) => {
  test.skip(Boolean(info.project.metadata.standalone));
  await page.goto("/#data?section=import");
  const sheet = page.getByRole("dialog", { name: "Import" });
  await sheet.getByLabel("CSV or XLSX File").evaluate((input: HTMLInputElement) => {
    const files = new DataTransfer();
    files.items.add(new File(["Course,Date,Holes,Hole,Score\nCedar Ridge,2026-05-17,9,1,5"], "rounds.csv", { type: "text/csv" }));
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await sheet.getByRole("button", { name: "Import Rounds", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Imported/ })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Play", exact: true }).click();
  const last = page.getByRole("region", { name: "Last round" });
  await expect(page.getByRole("heading", { name: "Cedar Ridge" })).toBeVisible();
  await expect(last.getByText("Cedar Ridge", { exact: true })).toBeVisible();
  await expect(last.getByText("5", { exact: true })).toBeVisible();
  await expect(last.getByText("Strokes", { exact: true })).toBeVisible();
  await expect(last.getByText(/1 scored/)).toBeVisible();
  await last.getByRole("button", { name: /Cedar Ridge/ }).click();
  await expect(page).toHaveURL(/#history\?round=/);
});
