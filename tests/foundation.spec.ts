import { expect, test } from "@playwright/test";
import "../src/app/home/home.e2e";

test("resumes the active session with the latest update, not the latest start", async ({ page }, info) => {
  test.skip(Boolean(info.project.metadata.standalone), "Requires the browser workspace without onboarding");
  await page.goto("/#game");
  for (const course of ["Older Links", "Newer Links"]) {
    await page.getByRole("button", { name: "Record a Round", exact: true }).click();
    await page.getByRole("textbox", { name: "Course Name" }).fill(course);
    await page.getByRole("button", { name: "Start Round" }).click();
    await page.getByRole("button", { name: "Close round" }).click();
  }
  const resume = page.getByRole("link", { name: "Resume active round" });
  await expect(resume).toHaveText(/Newer Links/);
  await page.getByRole("button", { name: "Resume Round: Older Links" }).click();
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("5");
  await page.getByRole("button", { name: "Close round" }).click();
  await expect(resume).toHaveText(/Older Links/);
});

test("opens the app, moves through history and inspects a source round", async ({ page }, info) => {
  test.skip(Boolean(info.project.metadata.standalone), "Standalone launch has its own workflow");
  await page.goto("/#home");
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) <= 720) {
    const tabBar = page.locator(".workspace-nav");
    for (const tab of await tabBar.locator("a, button").all()) {
      const size = await tab.boundingBox();
      expect(size?.height).toBeGreaterThanOrEqual(44);
      expect(size?.width).toBeGreaterThanOrEqual(44);
    }
    await expect(tabBar).toHaveCSS("min-height", "54px");
  }
  await page.getByRole("link", { name: "Game", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Game", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Game", exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog", { name: "Search Pin" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("r");
  const picker = page.getByRole("dialog", { name: "What are you recording?" });
  await expect(picker).toBeVisible();
  await picker.evaluate(async (dialog) => {
    await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
  });
  const grip = picker.locator(".sheet-handle");
  const handle = (await grip.boundingBox())!;
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(picker).toHaveAttribute("data-dragging", "");
  await page.mouse.move(x, y + 114, { steps: 4 });
  await page.mouse.up();
  await expect(picker).toHaveCount(0);
  await page.keyboard.press("j");
  await expect(page.getByRole("heading", { name: "Journal", exact: true })).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) >= 1120) {
    await page.goto("/#demo");
    const chart = page.getByRole("slider", { name: "Select Round on Chart" });
    const inspector = page.getByRole("complementary", { name: "Source record inspector" });
    await expect(inspector.getByRole("link", { name: "Open scorecard" })).toBeInViewport();
    const initial = await inspector.getByRole("link", { name: "Open scorecard" }).getAttribute("href");
    await chart.press("Home");
    await expect(inspector.getByRole("link", { name: "Open scorecard" })).not.toHaveAttribute("href", initial!);
    await inspector.getByRole("link", { name: "Open scorecard" }).click();
    await expect(page).toHaveURL(/#demo\?round=/);
  }
});

test("standalone first launch onboards once and recovers a round from storage", async ({ page, context }, info) => {
  test.skip(!info.project.metadata.standalone, "Standalone device project only");
  await context.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) => query === "(display-mode: standalone)" ? new Proxy(original(query), {
      get(target, key) { if (key === "matches") return true; const value = Reflect.get(target, key, target); return typeof value === "function" ? value.bind(target) : value; }
    }) : original(query);
  });
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "Welcome to Pin" })).toBeVisible();
  await page.getByRole("button", { name: "Get started" }).click();
  await page.getByRole("button", { name: "Record a round", exact: true }).click();
  await page.getByRole("textbox", { name: "Course Name" }).fill("Standalone Hills");
  await page.getByRole("button", { name: "Start Round" }).click();
  const strokes = page.getByRole("spinbutton", { name: "Strokes on this Hole" });
  await strokes.fill("5");
  await expect(page.getByText("Saved on this Device", { exact: true })).toBeAttached();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/");
  await expect(reopened.getByRole("dialog", { name: "Welcome to Pin" })).toHaveCount(0);
  await expect(reopened.getByRole("link", { name: "Resume active round" })).toBeInViewport();
  await reopened.getByRole("link", { name: "Resume active round" }).click();
  const recorder = reopened.getByRole("dialog", { name: "Record round" });
  await expect(recorder).toBeVisible();
  await recorder.getByRole("button", { name: /^Go to hole 1,/ }).click();
  await expect(recorder.getByRole("spinbutton", { name: "Strokes on this Hole" })).toHaveValue("5");
});

test("mobile workspace keeps glass chrome readable and in place while scrolling", async ({ page, browserName }, info) => {
  test.skip(Boolean(info.project.metadata.standalone) || (page.viewportSize()?.width ?? 0) > 720);
  await page.goto("/#demo");
  const heading = page.getByRole("heading", { name: "Game Trends" });
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const chart = page.getByRole("slider", { name: "Select Round on Chart" });
  await expect(chart).toBeVisible();
  await heading.evaluate((title) => window.scrollBy(0, title.getBoundingClientRect().top + 72));
  await expect.poll(async () => Math.abs((await heading.boundingBox())?.y ?? Infinity)).toBeLessThan(16);
  await expect(nav).toHaveCSS("backdrop-filter", "none");
  const dark = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme === "dark");
  await expect(nav).toHaveCSS("background-color", dark ? "rgb(44, 44, 46)" : "rgb(255, 255, 255)");
  await expect(nav).toHaveCSS("border-top-width", "1px");
  await expect(chart).toHaveCSS("backdrop-filter", "none");
  await nav.getByRole("button", { name: "Record" }).click();
  const sheet = page.getByRole("dialog", { name: "What are you recording?" });
  await expect(sheet).toHaveCSS("backdrop-filter", "blur(16px) saturate(1.35)");
  if (browserName === "chromium") {
    await page.emulateMedia({ forcedColors: "active" });
    await expect(sheet).toHaveCSS("backdrop-filter", "none");
  }
});
