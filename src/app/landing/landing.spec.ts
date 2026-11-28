import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { scoringTrend } from "./trend";

async function scrollStory(page: Page, progress: number) {
  await page.locator(".yardage-story").evaluate((story, progress) => {
    const rect = story.getBoundingClientRect();
    const frame = story.firstElementChild!.getBoundingClientRect();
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

  test("loads responsive course photography and lets the recorder alter the sample scorecard", async ({ page, viewport }) => {
    await expect(page.getByRole("heading", { name: "Track less. Understand more. Play better." })).toBeVisible();
    const photo = page.locator(".yardage-course picture img");
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));

    const recorder = page.getByRole("region", { name: "Interactive Record preview" });
    if (viewport && viewport.width < 768) {
      const nav = (await page.locator(".yardage-nav__bar").boundingBox())!;
      const title = (await page.locator(".yardage-copy h1").boundingBox())!;
      const instrument = (await recorder.boundingBox())!;
      expect(title.y).toBeGreaterThanOrEqual(nav.y + nav.height);
      expect(instrument.y + instrument.height).toBeLessThanOrEqual(viewport.height);
    }
    const signature = page.locator(".yardage-signature path").first();
    const original = await signature.getAttribute("d");
    await recorder.getByRole("button", { name: /^Go to hole 3,/ }).press("Enter");
    await recorder.getByRole("button", { name: "Increase strokes" }).press("Enter");
    await expect(recorder.locator(".pin-hole-label")).toContainText("Hole 3");
    await expect(signature).not.toHaveAttribute("d", original!);

    const edited = await signature.getAttribute("d");
    await scrollStory(page, .18);
    await page.getByRole("button", { name: "Add one stroke" }).press("Enter");
    await expect(signature).not.toHaveAttribute("d", edited!);
    await page.reload();
    await expect(signature).toHaveAttribute("d", original!);
  });

  test("scrubs one sticky stage in both directions with a single photo and glass object", async ({ page }) => {
    const frame = page.locator(".yardage-stage");
    const photo = frame.locator("[data-camera]");
    const shell = frame.locator(".yardage-shell__glass");
    await expect(frame).toHaveCSS("position", "sticky");
    await expect(photo).toHaveCount(1);
    await expect(shell).toHaveCount(1);
    await expect(frame.locator(".yardage-down")).toHaveCount(0);
    const src = await photo.evaluate((img: HTMLImageElement) => img.currentSrc);
    const start = await photo.evaluate((img) => getComputedStyle(img).transform);
    const originalShell = await shell.evaluate((element) => getComputedStyle(element).transform);
    await scrollStory(page, .225);
    await expect.poll(() => photo.evaluate((img) => getComputedStyle(img).transform)).not.toBe(start);
    await expect(page.getByRole("link", { name: "Scorecard" })).toHaveAttribute("aria-current", "location");
    await expect.poll(() => shell.evaluate((element) => getComputedStyle(element).transform)).not.toBe(originalShell);
    await expect(page.getByRole("region", { name: "Interactive Record preview" })).toHaveCount(0);
    await scrollStory(page, .5);
    await expect(page.getByRole("link", { name: "Trends" })).toHaveAttribute("aria-current", "location");
    await expect.poll(async () => Math.abs((await frame.boundingBox())!.y)).toBeLessThan(2);
    expect(await photo.evaluate((img: HTMLImageElement) => img.currentSrc)).toBe(src);
    await scrollStory(page, 0);
    await expect(page.getByRole("region", { name: "Interactive Record preview" })).toBeVisible();
    await expect.poll(() => photo.evaluate((img) => getComputedStyle(img).transform)).toBe(start);
  });

  test("draws the Round Signature and the five-round trend and supports keyboard scrubbing", async ({ page }) => {
    const signature = page.locator(".yardage-signature path").first();
    await scrollStory(page, .31);
    await expect(page.getByRole("link", { name: "Signature" })).toHaveAttribute("aria-current", "location");
    const initial = await signature.evaluate((path) => parseFloat(getComputedStyle(path).strokeDashoffset));
    expect(initial).toBeGreaterThan(0);
    await scrollStory(page, .37);
    await expect.poll(() => signature.evaluate((path) => parseFloat(getComputedStyle(path).strokeDashoffset))).toBe(0);
    const trend = page.locator("#chapter-trends");
    const chart = trend.locator(".chart-line");
    await scrollStory(page, .55);
    await expect(page.getByRole("link", { name: "Trends" })).toHaveAttribute("aria-current", "location");
    await expect.poll(() => chart.evaluate((path) => parseFloat(getComputedStyle(path).strokeDashoffset))).toBe(0);
    await expect(chart).toHaveAttribute("d", new RegExp(`^M[^MC]+(?:C[^MC]+){${scoringTrend.average.length - 1}}$`));
    await expect(trend.locator(".yardage-trend__point")).toHaveCount(scoringTrend.average.length + 4);

    const slider = trend.getByRole("slider", { name: "Select sample round" });
    await slider.press("Home");
    await expect(slider).toHaveAttribute("aria-valuenow", "1");
    await slider.press("ArrowRight");
    await expect(slider).toHaveAttribute("aria-valuenow", "2");
    await expect(trend.locator(".yardage-trend__cursor")).toBeVisible();
  });

  test("falls back to the scroll sampler without CSS timelines", async ({ page }) => {
    await page.addInitScript(() => {
      const supports = CSS.supports.bind(CSS);
      CSS.supports = (property: string, value?: string) => property.startsWith("animation-timeline")
        ? false
        : value === undefined ? supports(property) : supports(property, value);
    });
    await page.reload();
    const camera = page.locator("[data-camera]");
    await expect(camera).toHaveCSS("animation-name", "none");
    const original = await camera.evaluate((image) => getComputedStyle(image).transform);
    await scrollStory(page, .73);
    await expect(page.getByRole("link", { name: "Practice" })).toHaveAttribute("aria-current", "location");
    await expect.poll(() => camera.evaluate((image) => getComputedStyle(image).transform)).not.toBe(original);
  });

  test("turns the sample review into a practice session and tallies both outcomes", async ({ page }) => {
    await scrollStory(page, .73);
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

  test("supports keyboard chapter jumps to the closing Open app", async ({ page }) => {
    const finish = page.getByRole("link", { name: "Finish" });
    await finish.press("Enter");
    await expect(finish).toHaveAttribute("aria-current", "location");
    await expect(page.getByRole("heading", { name: "Play the long game." })).toBeFocused();
    await page.getByRole("link", { name: "Open app" }).click();
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  });

  test("keeps practice focus when the preview is used during a chapter jump", async ({ page }) => {
    await page.locator("#chapter-practice").evaluate((practice: HTMLElement) => {
      const generate = practice.querySelector<HTMLButtonElement>(".yardage-focus .yardage-primary")!;
      const observer = new MutationObserver(() => {
        if (practice.inert) return;
        observer.disconnect();
        generate.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        generate.click();
      });
      observer.observe(practice, { attributeFilter: ["inert"] });
    });
    const practiceLink = page.getByRole("link", { name: "Practice" });
    await practiceLink.press("Enter");
    const practice = page.getByRole("region", { name: "Interactive Focus preview" });
    await expect(practice.getByRole("status")).toContainText("Attempt 1 of 10");
    await page.evaluate(async () => {
      for (let frame = 0; frame < 30; frame++) await new Promise(requestAnimationFrame);
    });
    await expect(practice.getByRole("heading", { name: "Up & down challenge" })).toBeFocused();
  });

  test("honors reduced motion and opens Install Pin with the keyboard", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(page.locator(".yardage-stage")).toHaveCSS("position", "relative");
    await expect(page.locator("[data-camera]")).toHaveCSS("transform", "none");
    await page.getByRole("link", { name: "Signature" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Every round has a shape." })).toBeFocused();
    await expect(page.locator(".yardage-signature path").first()).toHaveCSS("stroke-dasharray", "none");
    await page.locator(".yardage-nav").getByRole("button", { name: "Install Pin" }).press("Enter");
    await expect(page.getByRole("dialog", { name: "Install Pin" })).toBeVisible();
  });

  test("keeps Open app in mobile reach after the hero", async ({ page, viewport }) => {
    test.skip(!viewport || viewport.width >= 768, "Mobile navigation");
    const open = page.locator(".yardage-nav").getByRole("link", { name: "Open app" });
    await expect(open).toHaveCount(0);
    await scrollStory(page, .54);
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
