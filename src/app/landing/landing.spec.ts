import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { scoringTrend } from "./trend";

async function scrollScene(page: Page, id: string, progress: number) {
  await page.locator(`#${id}`).evaluate((scene, progress) => {
    const rect = scene.getBoundingClientRect();
    const frame = scene.firstElementChild!.getBoundingClientRect();
    window.scrollTo({
      top: window.scrollY + rect.top + (rect.height - frame.height) * progress,
      behavior: "instant"
    });
  }, progress);
}

test.describe("Pin landing", () => {
  test.beforeEach(async ({ page }, info) => {
    test.skip(Boolean(info.project.metadata.standalone), "The public page is browser-only");
    await page.goto("/");
  });

  test("loads responsive course photography and lets the recorder alter the sample scorecard", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Track less. Understand more. Play better." })).toBeVisible();
    const photo = page.locator(".yardage-hero picture img");
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));

    const recorder = page.getByRole("region", { name: "Interactive Record preview" });
    const signature = page.getByRole("region", { name: "Round Signature preview" }).locator("path").first();
    const original = await signature.getAttribute("d");
    await recorder.getByRole("button", { name: /^Go to hole 3,/ }).click();
    await recorder.getByRole("button", { name: "Increase strokes" }).click();
    await expect(recorder.locator(".pin-hole-label")).toContainText("Hole 3");
    await expect(signature).not.toHaveAttribute("d", original!);

    const edited = await signature.getAttribute("d");
    await scrollScene(page, "chapter-scorecard", .64);
    await page.getByRole("button", { name: "Add one stroke" }).click();
    await expect(signature).not.toHaveAttribute("d", edited!);
    await page.reload();
    await expect(signature).toHaveAttribute("d", original!);
  });

  test("pins the scene while contours resolve into a five-round trend and supports keyboard scrubbing", async ({ page }) => {
    const trend = page.locator("#chapter-trends");
    const frame = trend.locator(".yardage-scene__frame");
    const contour = trend.locator(".yardage-trend-morph path").nth(2);
    const chart = trend.locator(".chart-line");
    await scrollScene(page, "chapter-trends", .12);
    await expect.poll(async () => Math.abs((await frame.boundingBox())!.y)).toBeLessThan(2);
    await expect(contour).toHaveAttribute("d", /^M/);
    const original = await contour.getAttribute("d");
    await scrollScene(page, "chapter-trends", .8);
    await expect.poll(async () => Math.abs((await frame.boundingBox())!.y)).toBeLessThan(2);
    await expect(contour).not.toHaveAttribute("d", original!);
    await expect(chart).toHaveAttribute("d", new RegExp(`^M[^MC]+(?:C[^MC]+){${scoringTrend.average.length - 1}}$`));
    await expect(trend.locator(".yardage-trend__point")).toHaveCount(scoringTrend.average.length + 4);

    const slider = trend.getByRole("slider", { name: "Select sample round" });
    await slider.press("Home");
    await expect(slider).toHaveAttribute("aria-valuenow", "1");
    await slider.press("ArrowRight");
    await expect(slider).toHaveAttribute("aria-valuenow", "2");
    await expect(trend.locator(".yardage-trend__cursor")).toBeVisible();
  });

  test("turns the sample review into a practice session and tallies both outcomes", async ({ page }) => {
    await scrollScene(page, "chapter-practice", .12);
    const practice = page.getByRole("region", { name: "Interactive Focus preview" });
    const review = page.locator(".yardage-source");
    await expect(review).toBeVisible();
    await practice.getByRole("button", { name: "Generate practice session" }).click();
    await expect(review).toBeHidden();
    await expect(practice.getByRole("heading", { name: "Up & down challenge" })).toBeFocused();
    await practice.getByRole("button", { name: "Saved par" }).click();
    await practice.getByRole("button", { name: "Missed", exact: true }).click();
    await expect(practice.getByRole("status")).toHaveText("Attempt 3 of 10 · 1 save");
    await practice.getByRole("button", { name: "Reset demo" }).click();
    await expect(practice.getByRole("button", { name: "Generate practice session" })).toBeVisible();
  });

  test("advances the Loop on scroll and supports direct selection and roving focus", async ({ page }) => {
    const loop = page.locator("#loop");
    const panel = loop.getByRole("tabpanel");
    await scrollScene(page, "loop", .1);
    await expect(loop.getByRole("tab", { name: "Play", exact: true })).toHaveAttribute("aria-selected", "true");
    await scrollScene(page, "loop", .72);
    await expect(loop.getByRole("tab", { name: "Practice" })).toHaveAttribute("aria-selected", "true");
    await expect(panel).toContainText("Work on one shot.");

    const understand = loop.getByRole("tab", { name: "Understand" });
    await understand.click();
    await expect(understand).toHaveAttribute("aria-selected", "true");
    await understand.press("ArrowRight");
    await expect(loop.getByRole("tab", { name: "Practice" })).toBeFocused();
    await expect(panel).toContainText("Work on one shot.");
  });

  test("honors reduced motion and opens Install Pin with the keyboard", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    const heading = page.locator(".yardage-line > span").first();
    await expect(heading).toHaveCSS("opacity", "1");
    await expect(page.locator("#loop .yardage-scene__frame")).toHaveCSS("position", "relative");
    await scrollScene(page, "loop", .7);
    await expect(page.getByRole("tab", { name: "Play", exact: true })).toHaveAttribute("aria-selected", "true");
    await page.locator(".yardage-nav").getByRole("button", { name: "Install Pin" }).press("Enter");
    await expect(page.getByRole("dialog", { name: "Install Pin" })).toBeVisible();
  });

  test("keeps Open app in mobile reach after the hero", async ({ page, viewport }) => {
    test.skip(!viewport || viewport.width >= 1024, "Mobile-only dock");
    const dock = page.locator(".yardage-dock");
    await expect(dock).toHaveCount(0);
    await scrollScene(page, "chapter-trends", .7);
    const open = dock.getByRole("link", { name: "Open app" });
    await expect(open).toBeInViewport();
    expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await open.click();
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  });

  test("has no axe WCAG A/AA violations", async ({ page }, info) => {
    test.skip(!info.project.metadata.screenshots, "Representative Safari device and theme coverage");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }))).toEqual([]);
  });
});

test("installed launch skips the public landing", async ({ page }, info) => {
  test.skip(!info.project.metadata.standalone, "Standalone emulation only");
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await page.goto("/");
  await expect(page.locator(".yardage-page")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Welcome to Pin|Home/i }).first()).toBeVisible();
});
