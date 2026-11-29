import { expect, test } from "@playwright/test";
import "../src/app/home/home.e2e";

test("resumes the active session with the latest update, not the latest start", async ({ page }, info) => {
  test.skip(Boolean(info.project.metadata.standalone), "Requires the browser workspace without onboarding");
  await page.goto("/#play");
  for (const course of ["Older Links", "Newer Links"]) {
    if (course === "Older Links") await page.getByRole("button", { name: "Start round", exact: true }).click();
    else { await page.getByText("More", { exact: true }).click(); await page.getByRole("button", { name: "Start another round" }).click(); }
    await page.getByRole("textbox", { name: "Course Name" }).fill(course);
    await page.getByRole("button", { name: "Start Round", exact: true }).click();
    await page.getByRole("button", { name: "Close round" }).click();
  }
  await expect(page.getByRole("heading", { name: "Newer Links" })).toBeVisible();
  await page.getByRole("link", { name: "Game", exact: true }).click();
  await page.getByRole("navigation", { name: "Game sections" }).getByRole("button", { name: "History" }).click();
  await page.getByRole("button", { name: /Older Links/ }).click();
  await page.getByRole("spinbutton", { name: "Strokes on this Hole" }).fill("5");
  await page.getByRole("button", { name: "Close round" }).click();
  await expect(page.getByRole("heading", { name: "Older Links" })).toBeVisible();
});

test("opens the app, moves through history and inspects a source round", async ({ page }, info) => {
  test.skip(Boolean(info.project.metadata.standalone), "Standalone launch has its own workflow");
  await page.goto("/#home");
  await expect(page.getByRole("heading", { name: "Play", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link")).toHaveText(["Play", "Practice", "Game"]);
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
  const sections = page.getByRole("navigation", { name: "Game sections" });
  await expect(sections.getByRole("button", { name: "Overview" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "No rounds yet" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Play", exact: true })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Game", exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog", { name: "Search Pin" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("r");
  const picker = page.getByRole("dialog", { name: "Start a round" });
  await expect(picker).toBeVisible();
  await picker.evaluate(async (dialog) => {
    await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
  });
  const grip = picker.locator(".sheet-handle");
  if ((page.viewportSize()?.width ?? 0) <= 720) {
    const handle = (await grip.boundingBox())!;
    const x = handle.x + handle.width / 2;
    const y = handle.y + handle.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    const height = (await picker.boundingBox())!.height;
    await page.mouse.move(x, y + height * .35, { steps: 4 });
    await expect(picker).toHaveClass(/\bvaul-dragging\b/);
    await page.mouse.up();
  } else {
    await expect(grip).toBeHidden();
    await page.keyboard.press("Escape");
  }
  await expect(picker).toHaveCount(0);
  await page.keyboard.press("j");
  await expect(page.getByRole("heading", { name: "History", exact: true })).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) >= 1120) {
    await page.goto("/#demo?view=trends");
    const chart = page.getByRole("slider", { name: "Select Round on Chart" });
    const inspect = page.getByRole("link", { name: /Open (latest chart|source) round/ });
    await expect(inspect).toBeInViewport();
    const initial = await inspect.getAttribute("href");
    await chart.press("Home");
    await expect(inspect).not.toHaveAttribute("href", initial!);
    await inspect.click();
    await expect(page).toHaveURL(/#demo\?round=/);
  }
});

test("standalone opens Play directly and recovers a round from storage", async ({ page, context }, info) => {
  test.skip(!info.project.metadata.standalone, "Standalone device project only");
  await context.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) => query === "(display-mode: standalone)" ? new Proxy(original(query), {
      get(target, key) { if (key === "matches") return true; const value = Reflect.get(target, key, target); return typeof value === "function" ? value.bind(target) : value; }
    }) : original(query);
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Play", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start round", exact: true }).click();
  await page.getByRole("textbox", { name: "Course Name" }).fill("Standalone Hills");
  await page.getByRole("button", { name: "Start Round", exact: true }).click();
  const strokes = page.getByRole("spinbutton", { name: "Strokes on this Hole" });
  await strokes.fill("5");
  await expect(page.getByText("Saved on this Device", { exact: true })).toBeAttached();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/");
  await expect(reopened.getByRole("dialog", { name: "Welcome to Pin" })).toHaveCount(0);
  await expect(reopened.getByRole("button", { name: "Resume round" })).toBeInViewport();
  await reopened.getByRole("button", { name: "Resume round" }).click();
  const recorder = reopened.getByRole("dialog", { name: "Record round" });
  await expect(recorder).toBeVisible();
  await recorder.getByRole("button", { name: /^Go to hole 1,/ }).click();
  await expect(recorder.getByRole("spinbutton", { name: "Strokes on this Hole" })).toHaveValue("5");
});

test("mobile workspace keeps glass chrome readable and in place while scrolling", async ({ page, browserName }, info) => {
  test.skip(Boolean(info.project.metadata.standalone) || (page.viewportSize()?.width ?? 0) > 720);
  await page.goto("/#demo?view=trends");
  const heading = page.getByRole("heading", { name: "Sample trends" });
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const chart = page.getByRole("slider", { name: "Select Round on Chart" });
  await expect(chart).toBeVisible();
  await heading.evaluate((title) => window.scrollBy(0, title.getBoundingClientRect().top + 72));
  const compact = page.locator(".workspace-compact-title");
  await expect(compact).toBeVisible();
  await expect(compact).toHaveText("Sample trends");
  await expect.poll(async () => Math.abs((await compact.boundingBox())?.y ?? Infinity)).toBeLessThan(16);
  await expect(nav).toHaveCSS("backdrop-filter", "none");
  const dark = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme === "dark");
  await expect(nav).toHaveCSS("background-color", dark ? "rgb(44, 44, 46)" : "rgb(255, 255, 255)");
  await expect(nav).toHaveCSS("border-top-width", "1px");
  await expect(chart).toHaveCSS("backdrop-filter", "none");
  await nav.getByRole("link", { name: "Play" }).click();
  await page.getByRole("button", { name: "Start round" }).click();
  const sheet = page.getByRole("dialog", { name: "Start a round" });
  await expect(sheet).toHaveCSS("backdrop-filter", "blur(16px) saturate(1.35)");
  if (browserName === "chromium") {
    await page.emulateMedia({ forcedColors: "active" });
    await expect(sheet).toHaveCSS("backdrop-filter", "none");
  }
});

test("standalone edge swipe returns to the previous page without requiring motion", async ({ page, context }, info) => {
  test.skip(!info.project.metadata.standalone);
  await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#play");
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  const edge = page.locator(".workspace-swipe-edge");
  const swipe = (to: number) => edge.evaluate((node, end) => {
    for (const [type, clientX] of [["pointerdown", 3], ["pointermove", end], ["pointerup", end]] as const) {
      node.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerId: 1, pointerType: "touch", isPrimary: true, clientX, clientY: 100
      }));
    }
  }, to);
  await swipe(15);
  await expect(page).toHaveURL(/#settings$/);
  await expect(page.locator(".workspace-canvas")).toHaveCSS("translate", "none");
  await expect(page.locator(".workspace-canvas")).toHaveCSS("left", "0px");
  await swipe(200);
  await expect(page).toHaveURL(/#play$/);
  await expect(page.getByRole("heading", { name: "Play" })).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(edge).toBeVisible();
  await swipe(200);
  await expect(page).toHaveURL(/#play$/);
});
