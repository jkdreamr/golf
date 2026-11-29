import { expect, test, type BrowserContext, type Page, type TestInfo } from "@playwright/test";

const roundButton = (page: Page) => page.getByRole("button", { name: /^Start round$/i });
const setup = (page: Page) => page.getByRole("dialog", { name: "Start a round" });
const recorded = (page: Page) => page.getByRole("dialog", { name: "Record round" });
const sheet = (page: Page) => page.getByRole("dialog", { name: "Spreadsheet" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const strokes = (page: Page) => page.getByRole("spinbutton", { name: "Strokes on this Hole" });
async function capture(page: Page, info: TestInfo, surface: string) {
  if (!info.project.metadata.screenshots || !/^(iPhone 15|Desktop Safari) (light|dark)$/.test(info.project.name)) return;
  if (surface === "completion") await page.locator("svg.play-signature__art").evaluate((svg) => {
    (svg as SVGSVGElement).setCurrentTime(1);
  });
  const project = info.project.name.toLowerCase().replaceAll(" ", "-");
  await page.screenshot({ path: info.outputPath(`${project}-${surface}.png`), animations: "disabled", scale: "css" });
}
async function launch(page: Page, context: BrowserContext, standalone: boolean) {
  if (standalone) await context.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) => query === "(display-mode: standalone)" ? new Proxy(original(query), {
      get(target, key) { if (key === "matches") return true; const value = Reflect.get(target, key, target); return typeof value === "function" ? value.bind(target) : value; }
    }) : original(query);
  });
  await page.goto("/#record");
  await expect(roundButton(page)).toBeVisible();
}

test("records terrain targets, keeps a manual score, and flies past the completion receipt", async ({ page, context }, info) => {
  await launch(page, context, !!info.project.metadata.standalone);
  await roundButton(page).click();
  await setup(page).getByRole("textbox", { name: /course name/i }).fill("Juniper Bend");
  await page.getByText("Round options", { exact: true }).click();
  await page.getByText("Course card", { exact: true }).click();
  await setup(page).getByRole("spinbutton", { name: "Hole 1 par", exact: true }).fill("4");
  await setup(page).getByRole("spinbutton", { name: "Hole 1 yardage", exact: true }).fill("386");
  await setup(page).getByRole("spinbutton", { name: "Hole 2 par", exact: true }).fill("3");
  await setup(page).getByRole("button", { name: /start round/i }).click();
  const recorder = recorded(page);
  const terrain = recorder.getByRole("group", { name: "Record on the course" });
  const green = terrain.getByRole("button", { name: "Hit green in regulation" });
  const miss = terrain.getByRole("button", { name: "Missed green in regulation" });
  const left = terrain.getByRole("button", { name: "Left rough" });
  const fairway = terrain.getByRole("button", { name: "Fairway" });
  await expect(strokes(page)).toBeEmpty();
  await expect(green).toHaveAttribute("aria-pressed", "false");
  await expect(miss).toHaveAttribute("aria-pressed", "false");
  await left.press("Enter");
  await expect(left).toHaveAttribute("aria-pressed", "true");
  await fairway.press("Space");
  await expect(fairway).toHaveAttribute("aria-pressed", "true");
  await green.click();
  await expect(green).toHaveAttribute("aria-pressed", "true");
  await expect(strokes(page)).toHaveValue("2");
  await terrain.getByRole("button", { name: "Add putt on the green" }).click();
  await expect(strokes(page)).toHaveValue("3");
  const dark = await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
  await expect(recorder).toHaveCSS("background-color", dark ? "rgb(16, 29, 39)" : "rgb(237, 242, 239)");
  await capture(page, info, "course-recorder");
  await button(page, "Remove a putt").click();
  await expect(page.getByLabel("Recorded putts")).toHaveText("0");
  await button(page, "Undo").click();
  await expect(page.getByLabel("Recorded putts")).toHaveText("1");
  await strokes(page).fill("1");
  await miss.press("Enter");
  await button(page, "+1 Putt").click();
  await expect(miss).toHaveAttribute("aria-pressed", "true");
  await expect(strokes(page)).toHaveValue("1");
  await expect(recorder.getByText("Putts exceed strokes")).toBeVisible();
  await expect(button(page, "Finish hole")).toBeDisabled();
  await strokes(page).fill("5");
  await button(page, "Finish hole").click();
  await expect(recorder.getByText("Hole complete", { exact: true })).toBeVisible();
  await button(page, "Next hole").click();
  await expect(recorder.getByRole("heading", { name: "Hole 2" })).toBeFocused();
  await expect(terrain.getByRole("button", { name: "Fairway" })).toHaveCount(0);
  await expect(recorder.locator(".recorder-course")).toHaveAttribute("data-flight", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(recorder.locator(".recorder-course")).toHaveCSS("animation-name", "none");
  if (page.viewportSize()?.width === 390 && page.viewportSize()?.height === 844) {
    expect(await recorder.locator(".play-recorder__main").evaluate((main) => main.scrollHeight <= main.clientHeight)).toBe(true);
    expect(await recorder.evaluate((surface) => surface.scrollHeight <= surface.clientHeight)).toBe(true);
  }
});

test("quick starts a saved course and restores an unknown-par hole and exact counts", async ({ page, context }, info) => {
  await launch(page, context, !!info.project.metadata.standalone);
  let started = performance.now();
  await roundButton(page).click();
  await setup(page).getByRole("textbox", { name: /course name/i }).pressSequentially("Cypress Point", { delay: 45 });
  await setup(page).getByRole("button", { name: /start round/i }).click();
  await expect(recorded(page)).toBeVisible();
  const firstSetup = performance.now() - started;
  await expect(recorded(page).getByText("Round in progress", { exact: true })).toHaveCount(0);
  await expect(recorded(page).getByText("Par unknown")).toBeVisible();
  const entry = (await recorded(page).locator(".play-recorder__main").boundingBox())!;
  const hole = (await recorded(page).getByRole("heading", { name: "Hole 1" }).boundingBox())!;
  expect(hole.y).toBeGreaterThanOrEqual(entry.y);
  expect(hole.y + hole.height).toBeLessThan(entry.y + entry.height);
  started = performance.now();
  await strokes(page).fill("5");
  await button(page, "+1 Putt").click();
  await button(page, "+1 Putt").click();
  const viewport = page.viewportSize();
  if (viewport && viewport.width >= 1120 && viewport.height >= 640) {
    await recorded(page).locator("summary").filter({ hasText: "Live scorecard" }).click();
    const card = recorded(page).getByRole("table", { name: "Live scorecard" });
    const row = card.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "1", exact: true }) });
    await expect(row.getByRole("cell").nth(1)).toHaveText("5");
    await expect(row.getByRole("cell").nth(2)).toHaveText("2");
    await recorded(page).locator("summary").filter({ hasText: "Live scorecard" }).click();
  }
  await button(page, "Finish hole").click();
  await button(page, "Next hole").click();
  await expect(recorded(page).getByRole("heading", { name: "Hole 2" })).toBeVisible();
  await expect(recorded(page).locator('[role="status"]')).toHaveText("Saved on this Device");
  const essential = performance.now() - started;
  await strokes(page).fill("12");
  await button(page, "More").click();
  await page.getByRole("spinbutton", { name: "Putts", exact: true }).fill("10");
  await page.getByRole("spinbutton", { name: "Penalties" }).fill("0");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(recorded(page).locator('[role="status"]')).toHaveText("Saved on this Device");
  await page.reload();
  await expect(recorded(page).getByRole("heading", { name: "Hole 2" })).toBeVisible();
  await expect(strokes(page)).toHaveValue("12");
  await button(page, "More").click();
  await expect(page.getByRole("spinbutton", { name: "Putts", exact: true })).toHaveValue("10");
  await expect(page.getByRole("spinbutton", { name: "Penalties" })).toHaveValue("0");
  await button(page, "Finish round").click();
  const complete = page.getByRole("dialog", { name: "Round complete" });
  await expect(complete.getByText("2 holes played")).toBeVisible();
  await expect(complete.getByRole("region", { name: "Round summary" }).getByText("17", { exact: true })).toBeVisible();
  await expect(complete.getByLabel("Round Signature contour artwork", { exact: false })).toBeVisible();
  await expect(complete.getByRole("img", { name: /Round Signature contour artwork/ })).toHaveAttribute("width", "400");
  await capture(page, info, "completion");
  const downloaded = page.waitForEvent("download");
  await complete.getByRole("button", { name: "Save PNG" }).click();
  const png = await downloaded;
  expect(png.suggestedFilename()).toBe("pin-cypress-point-signature.png");
  expect(await png.failure()).toBeNull();
  await button(page, "Done").click();
  if (page.viewportSize()!.width < 760) {
    const nines = page.getByRole("group", { name: "Choose nine" });
    const front = nines.getByRole("button", { name: "Front nine" });
    const back = nines.getByRole("button", { name: "Back nine" });
    await expect(front).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("group", { name: "Front nine", exact: true })).toBeVisible();
    await back.click();
    await expect(back).toHaveAttribute("aria-pressed", "true");
    await expect(front).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("group", { name: "Back nine", exact: true })).toBeVisible();
    await expect(page.getByRole("group", { name: "Front nine", exact: true })).toBeHidden();
  }
  await page.goto("/#record");
  await expect(roundButton(page)).toBeVisible();
  started = performance.now();
  await roundButton(page).click();
  await expect(setup(page).getByRole("img", { name: "Round signature thumbnail" })).toHaveAttribute("width", "48");
  await button(page, "Quick start Cypress Point").click();
  await expect(recorded(page).getByRole("heading", { name: "Hole 1" })).toBeVisible();
  const repeat = performance.now() - started;
  console.log(`PIN_PLAY_TIMING ${info.project.name} ${JSON.stringify({ firstSetup: Math.round(firstSetup), essential: Math.round(essential), repeat: Math.round(repeat), repeatActions: 2 })}`);
  expect(firstSetup).toBeLessThan(20_000);
  expect(essential).toBeLessThan(10_000);
});

test("sets a partial length and retains the actual hole number after reload", async ({ page, context }, info) => {
  await launch(page, context, !!info.project.metadata.standalone);
  await roundButton(page).click();
  await setup(page).getByRole("textbox", { name: /course name/i }).fill("Spyglass Hill");
  await page.getByText("Round options", { exact: true }).click();
  await button(page, "Partial").click();
  await setup(page).getByRole("combobox", { name: "Starting hole" }).selectOption({ label: "17" });
  await setup(page).getByRole("combobox", { name: "Holes to play" }).selectOption("3");
  await setup(page).getByRole("button", { name: /start round/i }).click();
  await expect(recorded(page).getByRole("heading", { name: "Hole 17" })).toBeVisible();
  await expect(recorded(page).getByRole("group", { name: "Holes", exact: true }).getByRole("button")).toHaveCount(3);
  await strokes(page).fill("5");
  await button(page, "Finish hole").click();
  await button(page, "Next hole").click();
  await page.reload();
  await expect(recorded(page).getByRole("heading", { name: "Hole 18" })).toBeVisible();
  await button(page, "Next hole").click();
  await expect(recorded(page).getByRole("heading", { name: "Hole 1" })).toBeVisible();
  await button(page, "Finish round").click();
  await expect(page.getByRole("dialog", { name: "Round complete" }).getByText("1 hole played")).toBeVisible();
});

test("starts a back nine at the chosen hole and navigates the actual course labels", async ({ page, context }, info) => {
  await launch(page, context, !!info.project.metadata.standalone);
  await roundButton(page).click();
  await setup(page).getByRole("textbox", { name: /course name/i }).fill("Point Lobos");
  await capture(page, info, "setup");
  await page.getByText("Round options", { exact: true }).click();
  await page.getByText("Course card", { exact: true }).click();
  await button(page, "Back nine").click();
  await setup(page).getByRole("combobox", { name: "Starting hole" }).selectOption({ label: "14" });
  await setup(page).getByRole("combobox", { name: /stat sheet/i }).selectOption({ label: "Performance" });
  await setup(page).getByRole("spinbutton", { name: "Hole 14 par" }).fill("5");
  await setup(page).getByRole("button", { name: /start round/i }).click();
  await expect(recorded(page).getByRole("heading", { name: "Hole 14" })).toBeVisible();
  await expect(recorded(page).getByRole("button", { name: /^Go to hole 1,/ })).toHaveCount(0);
  await strokes(page).fill("4");
  await button(page, "+1 Putt").click();
  await expect(recorded(page).getByRole("combobox", { name: "Approach club" })).toBeHidden();
  await button(page, "More").click();
  const more = page.getByRole("dialog", { name: "More" });
  await more.getByRole("combobox", { name: "Approach club" }).selectOption("8i");
  await more.getByRole("button", { name: "Close dialog" }).click();
  const main = recorded(page).locator(".play-recorder__main");
  await main.dispatchEvent("pointerdown", { pointerType: "touch", clientX: 270, clientY: 170, bubbles: true });
  await main.dispatchEvent("pointerup", { pointerType: "touch", clientX: 110, clientY: 175, bubbles: true });
  await expect(recorded(page).getByRole("heading", { name: "Hole 15" })).toBeVisible();
  await button(page, "Previous hole").click();
  await expect(strokes(page)).toHaveValue("4");
  await capture(page, info, "recorder");
  await button(page, "More").click();
  await button(page, "Finish round").click();
  const complete = page.getByRole("dialog", { name: "Round complete" });
  await complete.locator("summary").filter({ hasText: /^More$/ }).click();
  await complete.getByRole("combobox", { name: "Scorecard metric" }).selectOption({ label: "Approach club" });
  await expect(complete.getByRole("button", { name: "Hole 14, Approach club: 8i" })).toHaveAttribute("aria-pressed", "true");
  await expect(complete.getByRole("complementary", { name: "Selected hole" })).toContainText("8i");
});

test("previews spreadsheet paste, rejects invalid blocks and undoes an applied block", async ({ page, context }, info) => {
  await launch(page, context, !!info.project.metadata.standalone);
  await roundButton(page).click();
  await setup(page).getByRole("textbox", { name: /course name/i }).fill("Pasatiempo");
  await page.getByText("Round options", { exact: true }).click();
  await setup(page).getByRole("combobox", { name: "Entry method" }).selectOption("table");
  await setup(page).getByRole("button", { name: /start round/i }).click();
  const score = sheet(page).getByRole("spinbutton", { name: "Hole 1 score" });
  await expect(score).toBeVisible();
  await score.evaluate((input) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "4\t2\tNo\n1\t3\tYes");
    input.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  });
  const paste = sheet(page).getByRole("textbox", { name: "Paste from hole 1, strokes" });
  await expect(sheet(page).getByRole("alert")).toContainText("Hole 2. Putts exceed strokes.");
  await expect(score).toHaveValue("");
  await paste.fill("4\t0\tNo\n6\t5\tYes");
  await button(page, "Preview paste").click();
  await expect(sheet(page).getByText("2 holes to update")).toBeVisible();
  await button(page, "Apply paste").click();
  await expect(score).toHaveValue("4");
  await expect(sheet(page).getByRole("spinbutton", { name: "Hole 1 putts" })).toHaveValue("0");
  await expect(sheet(page).getByRole("combobox", { name: "Hole 1 GIR" })).toHaveValue("false");
  await score.press("Enter");
  await expect(sheet(page).getByRole("spinbutton", { name: "Hole 2 score" })).toBeFocused();
  await capture(page, info, "spreadsheet");
  await sheet(page).getByRole("spinbutton", { name: "Hole 2 score" }).press("Shift+Enter");
  await expect(score).toBeFocused();
  await button(page, "Undo last change").click();
  await expect(score).toHaveValue("");
  await expect(sheet(page).getByRole("combobox", { name: "Hole 1 GIR" })).toHaveValue("");
  await sheet(page).getByRole("button", { name: "Hole by hole" }).click();
  await expect(recorded(page).getByRole("button", { name: "Go to hole 1, not entered" })).toBeVisible();
});
