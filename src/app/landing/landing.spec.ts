import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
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
    window.scrollTo({ top: window.scrollY + rect.top + (rect.height - frame.height) * progress, behavior: "instant" });
  }, progress);
}

test.describe("Pin landing", () => {
  test.beforeEach(async ({ page }, info) => {
    test.skip(Boolean(info.project.metadata.standalone), "The public page is browser-only");
    await page.goto("/");
  });

  test("shows authentic Pin screens with no interactive marketing controls", async ({ page, viewport }) => {
    const course = page.locator(".yardage-course img");
    await expect(course).toHaveCount(1);
    await expect.poll(() => course.evaluate((img: HTMLImageElement) => img.currentSrc)).toContain(
      viewport && viewport.width < 768 ? "hero-course-mobile" : "hero-course-");
    await expect(page.locator('.yardage-page a[href="#play"]')).toHaveText(["Open app", "Open app"]);
    await expect(page.getByText("Try the demo")).toHaveCount(0);
    await expect(page.locator(".yardage-page :is(button, input, select, [role=slider])")).toHaveCount(0);
    await expect(page.locator(".yardage-beat")).toHaveCount(4);
    for (const beat of await page.locator(".yardage-beat").all()) {
      await expect(beat.locator("h1, h2, h3")).toHaveCount(1);
      expect(await beat.locator("p").count()).toBeLessThanOrEqual(1);
    }
    for (const [i, alt] of [
      "Pin recording a birdie on the first hole at Juniper Ridge.",
      "A completed round at Juniper Ridge with 74 strokes, a scorecard, and round stats.",
      "Pin’s Play home showing Juniper Ridge and Start round."
    ].entries()) {
      await scrollStory(page, chapters[i].at);
      const screen = page.getByRole("img", { name: alt });
      await expect(screen).toBeInViewport();
      await expect.poll(() => screen.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(780);
      for (const layer of await screen.locator("xpath=..").locator("[data-screen-layer]").all()) {
        await expect.poll(() => layer.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      }
      const frame = await screen.locator("xpath=../..").evaluate((phone: HTMLElement) => ({
        width: phone.offsetWidth, height: phone.offsetHeight
      }));
      expect(frame.width).toBeGreaterThan(190);
      expect(frame.height / frame.width).toBeCloseTo(1000 / 483, 1);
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
    await scrollStory(page, .34);
    await expect(page.getByRole("heading", { name: "Read the round." })).toHaveCSS("color", "rgb(29, 29, 31)");
    await expect(page.getByText("Your scorecard at a glance.")).toHaveCSS("color", "rgb(110, 110, 115)");
    await expect(page.locator(".yardage-stage")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  });

  test("scrubs the sheet snaps, row entries and collapsing title in one sticky stage", async ({ page }) => {
    const stage = page.locator(".yardage-stage");
    await expect(stage).toHaveAttribute("data-motion", /static|scrub/);
    test.skip(await stage.getAttribute("data-motion") === "static", "Short screens use the static composition");
    await expect(stage).toHaveCSS("position", "sticky");
    const sheet = page.locator('[data-screen-layer="sheet"]');
    const resting = await sheet.evaluate((element) => getComputedStyle(element).transform);
    const photo = page.locator(".yardage-course img");
    const hero = page.getByRole("heading", { level: 1 });
    await hero.focus();
    await scrollStory(page, .09);
    await expect(sheet).not.toHaveCSS("transform", resting);
    await expect(photo).not.toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
    await expect(page.locator("#start [data-product]")).toHaveCSS("transform", /^matrix3d\(/);
    const half = await sheet.evaluate((element) => getComputedStyle(element).transform);
    await scrollStory(page, .105);
    await expect(sheet).toHaveCSS("transform", half);
    await scrollStory(page, .168);
    await expect(sheet).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");

    const row = page.locator('[data-screen-layer="row-4"]');
    await scrollStory(page, .22);
    await expect(row).toHaveCSS("opacity", "0");
    await expect(page.getByRole("heading", { name: "Read the round." })).not.toBeFocused();
    await scrollStory(page, .36);
    await expect(row).toHaveCSS("opacity", "1");

    const title = page.locator('[data-screen-layer="game-title"]');
    await scrollStory(page, .54);
    await expect(title).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
    await scrollStory(page, .75);
    await expect(title).toHaveCSS("transform", /^matrix\(0\.48,/);
    await expect(page.locator(".yardage-beat:not([inert]) .yardage-copy :is(h1,h2)")).toHaveCount(1);
  });

  test("supports keyboard chapter jumps to the closing Open app", async ({ page, viewport }) => {
    test.skip(!viewport || viewport.width < 768, "Chapter links are desktop-only");
    const finish = page.getByRole("link", { name: "Finish" });
    await finish.press("Enter");
    await expect(finish).toHaveAttribute("aria-current", "location");
    await expect(page.getByRole("heading", { name: "Play the long game." })).toBeFocused();
    await page.locator("#finish").getByRole("link", { name: "Open app" }).click();
    await expect(page.getByRole("heading", { name: "Play", exact: true })).toBeVisible();
  });

  test("honors reduced motion with static phone screens", async ({ page }) => {
    const stage = page.locator(".yardage-stage");
    await expect(stage).toHaveAttribute("data-motion", /static|scrub/);
    const scrubs = await stage.getAttribute("data-motion") === "scrub";
    const row = page.locator('[data-screen-layer="row-4"]');
    if (scrubs) {
      await scrollStory(page, .22);
      await expect(row).toHaveCSS("opacity", "0");
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(stage).toHaveAttribute("data-motion", "static");
    await expect(page.locator(".yardage-beat[inert]")).toHaveCount(0);
    await scrollStory(page, .34);
    await expect(page.locator("#chapter-scorecard [data-product]")).toHaveCSS("transform", "none");
    await expect(page.locator(".yardage-course img")).toHaveCSS("transform", "none");
    await expect(page.locator('[data-screen-layer="row-4"]')).toHaveCSS("opacity", "1");
    await expect(page.locator('[data-screen-layer="game-title"]')).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
    if (scrubs) {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await expect(stage).toHaveAttribute("data-motion", "scrub");
      await scrollStory(page, .22);
      await expect(row).toHaveCSS("opacity", "0");
    }
  });

  test("keeps Open app in mobile reach after the hero", async ({ page, viewport }) => {
    test.skip(!viewport || viewport.width >= 768, "Mobile navigation");
    const open = page.locator(".yardage-nav").getByRole("link", { name: "Open app" });
    await expect(open).toBeInViewport();
    await expect(page.getByRole("navigation", { name: "Landing chapters" })).toHaveCount(0);
    const bar = (await page.locator(".yardage-nav__bar").boundingBox())!;
    expect(bar.height).toBeLessThan(55);
    await scrollStory(page, .67);
    await expect(open).toBeInViewport();
    expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await open.click();
    await expect(page.getByRole("heading", { name: "Play", exact: true })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: /Welcome to Pin|^Play$/i }).first()).toBeVisible();
});
