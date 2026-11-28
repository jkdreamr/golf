import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { scoringTrend } from "./trend";
import { chapters } from "./story";

async function scrollStory(page: Page, progress: number) {
  const stage = page.locator(".yardage-stage");
  await expect(stage).toHaveAttribute("data-motion", /static|scrub/);
  if (await stage.getAttribute("data-motion") === "static") {
    const chapter = chapters.reduce((nearest, next) =>
      Math.abs(next.at - progress) < Math.abs(nearest.at - progress) ? next : nearest);
    await page.locator(`#${chapter.id}`).evaluate((beat) => beat.scrollIntoView({ behavior: "instant" }));
    return;
  }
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
    await expect(page.getByRole("heading", { name: "Your golf. In focus." })).toBeVisible();
    const photo = page.locator(".yardage-course picture img");
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));

    const recorder = page.getByRole("region", { name: "Interactive Record preview" });
    if (viewport && viewport.width < 768) {
      const nav = (await page.locator(".yardage-nav__bar").boundingBox())!;
      const title = (await page.locator(".yardage-copy h1").boundingBox())!;
      const instrument = (await recorder.boundingBox())!;
      expect(title.y).toBeGreaterThanOrEqual(nav.y + nav.height);
      expect(instrument.width / viewport.width).toBeGreaterThan(.8);
      if (await page.locator(".yardage-stage").getAttribute("data-motion") === "scrub") {
        expect(instrument.y + instrument.height).toBeLessThanOrEqual(viewport.height);
      }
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

  test("scrubs one sticky stage with a single course shot and fully legible chapters", async ({ page }) => {
    const frame = page.locator(".yardage-stage");
    await expect(frame).toHaveAttribute("data-motion", /static|scrub/);
    test.skip(await frame.getAttribute("data-motion") === "static", "Short screens use the static composition");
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
    await expect(page.getByRole("heading", { name: "Read the round." })).toBeVisible();
    await expect.poll(() => shell.evaluate((element) => getComputedStyle(element).transform)).not.toBe(originalShell);
    await expect(page.getByRole("region", { name: "Interactive Record preview" })).toHaveCount(0);
    await scrollStory(page, .5);
    await expect(page.getByRole("heading", { name: "See your game change." })).toBeVisible();
    await expect.poll(async () => Math.abs((await frame.boundingBox())!.y)).toBeLessThan(2);
    expect(await photo.evaluate((img: HTMLImageElement) => img.currentSrc)).toBe(src);
    await scrollStory(page, 0);
    await expect(page.getByRole("region", { name: "Interactive Record preview" })).toBeVisible();
    await expect.poll(() => photo.evaluate((img) => getComputedStyle(img).transform)).toBe(start);
    for (const progress of [.08, .09, .1, .26, .27, .28, .44, .45, .46, .63, .64, .83, .84]) {
      await scrollStory(page, progress);
      await page.evaluate(() => new Promise(requestAnimationFrame));
      const copy = frame.locator(".yardage-beat:not([inert]) .yardage-copy");
      await expect(copy).toHaveCount(1);
      await expect(copy).toHaveCSS("opacity", "1");
      await expect(copy).toBeInViewport({ ratio: .99 });
    }
  });

  test("uses the system product typography and palette at phone and desktop sizes", async ({ page }) => {
    for (const [width, size] of [[390, "48px"], [1440, "96px"]] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      const hero = page.getByRole("heading", { name: "Your golf. In focus." });
      await expect(hero).toHaveCSS("font-family", /-apple-system, BlinkMacSystemFont, system-ui, Inter, sans-serif/);
      await expect(hero).toHaveCSS("font-size", size);
      await expect(hero).toHaveCSS("font-weight", "600");
      await expect(hero).toHaveCSS("color", "rgb(245, 245, 247)");
      await expect(page.getByText("A private golf journal.")).toHaveCSS("font-size", "17px");
      await expect(page.locator(".yardage-nav").getByRole("link", { name: "Open app" })).toHaveCSS("background-color", "rgb(0, 113, 227)");
    }
    await scrollStory(page, .36);
    await expect(page.getByRole("heading", { name: "Every round has a shape." })).toHaveCSS("color", "rgb(245, 245, 247)");
    await expect(page.getByText("Your score becomes a Round Signature.")).toHaveCSS("color", "rgb(245, 245, 247)");
    await expect(page.locator(".yardage-stage")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  });

  test("shows the Round Signature and five-round trend and supports keyboard scrubbing", async ({ page }) => {
    const signature = page.locator(".yardage-signature path").first();
    await scrollStory(page, .31);
    await expect(page.getByRole("heading", { name: "Every round has a shape." })).toBeVisible();
    await expect(signature).toHaveCSS("stroke-dasharray", "none");
    await scrollStory(page, .37);
    await expect(signature).toBeInViewport();
    const trend = page.locator("#chapter-trends");
    const chart = trend.locator(".chart-line");
    await scrollStory(page, .55);
    await expect(page.getByRole("heading", { name: "See your game change." })).toBeVisible();
    await expect(chart).toHaveCSS("stroke-dasharray", "none");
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
    await expect(page.locator(".yardage-stage")).toHaveAttribute("data-motion", /static|scrub/);
    test.skip(await page.locator(".yardage-stage").getAttribute("data-motion") === "static", "Short screens use the static composition");
    const camera = page.locator("[data-camera]");
    await expect(camera).toHaveCSS("animation-name", "none");
    const original = await camera.evaluate((image) => getComputedStyle(image).transform);
    await scrollStory(page, .73);
    await expect(page.getByRole("heading", { name: "Give practice a purpose." })).toBeVisible();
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

  test("supports keyboard chapter jumps to the closing Open app", async ({ page, viewport }) => {
    test.skip(!viewport || viewport.width < 768, "Chapter links are desktop-only");
    const finish = page.getByRole("link", { name: "Finish" });
    await finish.press("Enter");
    await expect(finish).toHaveAttribute("aria-current", "location");
    await expect(page.getByRole("heading", { name: "Play the long game." })).toBeFocused();
    await page.locator("#finish").getByRole("link", { name: "Open app" }).click();
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  });

  test("keeps practice focus when the preview is used during a chapter jump", async ({ page, viewport }) => {
    test.skip(!viewport || viewport.width < 768, "Chapter links are desktop-only");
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

  test("honors reduced motion and opens Install Pin with the keyboard", async ({ page, viewport }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(page.locator(".yardage-stage")).toHaveCSS("position", "relative");
    await expect(page.locator("[data-camera]")).toHaveCSS("transform", "none");
    if (viewport && viewport.width >= 768) {
      await page.getByRole("link", { name: "Signature" }).press("Enter");
      await expect(page.getByRole("heading", { name: "Every round has a shape." })).toBeFocused();
    } else {
      await expect(page.getByRole("navigation", { name: "Landing chapters" })).toHaveCount(0);
      await scrollStory(page, .36);
      await expect(page.getByRole("heading", { name: "Every round has a shape." })).toBeInViewport();
    }
    await expect(page.locator(".yardage-signature path").first()).toHaveCSS("stroke-dasharray", "none");
    await page.locator(".yardage-nav").getByRole("button", { name: "Install Pin" }).press("Enter");
    await expect(page.getByRole("dialog", { name: "Install Pin" })).toBeVisible();
  });

  test("keeps Open app in mobile reach after the hero", async ({ page, viewport }) => {
    test.skip(!viewport || viewport.width >= 768, "Mobile navigation");
    const open = page.locator(".yardage-nav").getByRole("link", { name: "Open app" });
    await expect(open).toBeInViewport();
    await expect(page.getByRole("navigation", { name: "Landing chapters" })).toHaveCount(0);
    const bar = (await page.locator(".yardage-nav__bar").boundingBox())!;
    expect(bar.height).toBeLessThan(55);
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
