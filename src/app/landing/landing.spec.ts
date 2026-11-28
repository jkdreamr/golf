import { expect, test } from "@playwright/test";

test.describe("Pin landing experience", () => {
  test("hero renders real golf photography, live recorder demo, and zero overflow", async ({ page }) => {
    await page.goto("/");

    const headline = page.getByRole("heading", { name: "Track less. Understand more. Play better." });
    await expect(headline).toBeVisible();

    const heroPhoto = page.locator(".yardage-relief__photo");
    await expect(heroPhoto).toBeVisible();
    const loaded = await heroPhoto.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
    expect(loaded).toBe(true);

    // Interactive Record preview works without leaving the landing page
    const recordDemo = page.getByRole("region", { name: "Interactive Record preview" });
    await recordDemo.getByRole("button", { name: /^Go to hole 3,/ }).click();
    const strokesBefore = await recordDemo.locator(".pin-score-control output").textContent();
    await recordDemo.getByRole("button", { name: "Increase strokes" }).click();
    const strokesAfter = await recordDemo.locator(".pin-score-control output").textContent();
    expect(strokesAfter).not.toBe(strokesBefore);

    const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasOverflow).toBe(false);
  });

  test("scorecard mutation updates Round Signature and focus demo logs attempts", async ({ page }) => {
    await page.goto("/");

    const scorecardChapter = page.locator("#chapter-scorecard");
    await scorecardChapter.scrollIntoViewIfNeeded();
    const signature = scorecardChapter.getByRole("region", { name: "Round Signature preview" });
    const beforePath = await signature.locator("path").first().getAttribute("d");
    await scorecardChapter.getByRole("button", { name: "Add one stroke" }).click();
    const afterPath = await signature.locator("path").first().getAttribute("d");
    expect(afterPath).not.toBe(beforePath);

    const focusDemo = page.getByRole("region", { name: "Interactive Focus preview" });
    await focusDemo.scrollIntoViewIfNeeded();
    await focusDemo.getByRole("button", { name: "Generate practice session" }).click();
    await focusDemo.getByRole("button", { name: "Saved par" }).click();
    await expect(focusDemo).toContainText("1 save");
    await focusDemo.getByRole("button", { name: "Reset demo" }).click();
    await expect(focusDemo.getByRole("button", { name: "Generate practice session" })).toBeVisible();
  });

  test("orbital loop selector supports click and keyboard navigation", async ({ page }) => {
    await page.goto("/");

    const loop = page.locator("#loop");
    await loop.scrollIntoViewIfNeeded();

    const playTab = loop.getByRole("tab", { name: /Play/ });
    const understandTab = loop.getByRole("tab", { name: /Understand/ });
    const panel = loop.getByRole("tabpanel");

    await expect(playTab).toHaveAttribute("aria-selected", "true");
    await expect(panel).toContainText("Stay in the round.");

    await understandTab.click();
    await expect(understandTab).toHaveAttribute("aria-selected", "true");
    await expect(panel).toContainText("Read the honest denominator.");

    await understandTab.press("ArrowRight");
    await expect(loop.getByRole("tab", { name: /Practice/ })).toHaveAttribute("aria-selected", "true");
    await expect(panel).toContainText("Train one pattern at a time.");
  });

  test("respects prefers-reduced-motion with full static visibility", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const headline = page.getByRole("heading", { name: "Track less. Understand more. Play better." });
    await expect(headline).toBeVisible();
    const opacity = await headline.locator(".yardage-line > span").first().evaluate((el) => getComputedStyle(el).opacity);
    expect(Number(opacity)).toBe(1);
  });

  test("mobile sticky Open app dock appears after scrolling past hero", async ({ page, viewport }) => {
    test.skip(!viewport || viewport.width >= 1024, "Mobile-only sticky dock check");
    await page.goto("/");

    await page.locator("#chapter-trends").scrollIntoViewIfNeeded();
    const dock = page.locator(".yardage-dock");
    await expect(dock.getByRole("link", { name: "Open app" })).toBeVisible();
  });
});
