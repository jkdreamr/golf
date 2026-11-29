import { expect, test, type Page, type TestInfo } from "@playwright/test";
import type { Round } from "../src/domain/types";

const stanford = "Stanford University Golf Course";
const book = "/#yardage?course=relation-3570691";

test.beforeEach(({}, info) => {
  test.skip(!/^(Desktop Safari|iPhone 15) (light|dark)$/.test(info.project.name), "Bay Area pilot WebKit matrix");
});

async function shot(page: Page, info: TestInfo, name: string) {
  const folder = process.env.PIN_COURSE_SCREENSHOTS;
  if (folder) await page.screenshot({ path: `${folder}/${name}-${info.project.name.replaceAll(" ", "-")}.png`, scale: "css", animations: "disabled" });
}

function savedRounds(page: Page) {
  return page.evaluate(() => new Promise<Round[]>((resolve, reject) => {
    const db = indexedDB.open("pin-local");
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const connection = db.result;
      const request = connection.transaction("rounds").objectStore("rounds").getAll();
      request.onerror = () => { connection.close(); reject(request.error); };
      request.onsuccess = () => { connection.close(); resolve(request.result); };
    };
  }));
}

test("confirms the catalog scorecard before recording and freezes the submitted data", async ({ page }, info) => {
  await page.goto("/#play");
  await page.getByRole("button", { name: "Start round" }).click();
  await page.getByRole("button", { name: "Find a course" }).click();
  const search = page.getByRole("searchbox", { name: "Bay Area courses" });
  await search.fill("the old course");
  await expect(page.getByText("No matching courses")).toBeVisible();
  await search.fill("stanford");
  await page.getByRole("button", { name: new RegExp(stanford) }).click();
  if (info.project.name.startsWith("iPhone")) {
    const drawer = page.getByRole("dialog", { name: "Scorecard" });
    await expect(drawer).toBeVisible();
    await drawer.evaluate((element) => Promise.allSettled(element.getAnimations().map((animation) => animation.finished)));
    expect((await drawer.boundingBox())?.y).toBeGreaterThan(340);
    await drawer.getByRole("button", { name: "Expand drawer" }).click();
    await expect(drawer).toHaveAttribute("data-expanded", "");
    await drawer.getByRole("button", { name: "Close dialog" }).click();
    await expect(search).toHaveValue("stanford");
    await page.getByRole("button", { name: new RegExp(stanford) }).click();
  }
  const useCard = page.getByRole("button", { name: "Use scorecard" });
  await expect(useCard).toBeDisabled();
  await page.getByRole("radio", { name: "Front nine" }).check();
  await expect(useCard).toBeDisabled();
  await page.getByRole("radio", { name: "Enter tee" }).check();
  await expect(useCard).toBeDisabled();
  await page.getByRole("radio", { name: "Unknown tee" }).check();
  await expect(useCard).toBeEnabled();
  await shot(page, info, "confirm");
  await useCard.click();
  await expect(page.getByText("9 holes · Unknown tee")).toBeVisible();
  await page.getByText("Round options", { exact: true }).click();
  await page.getByText("Course card", { exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "Hole 1 par", exact: true })).not.toHaveValue("");
  await expect(page.getByRole("spinbutton", { name: "Hole 1 yardage", exact: true })).toHaveValue("");
  await page.getByRole("spinbutton", { name: "Hole 1 par", exact: true }).fill("6");
  await page.getByRole("button", { name: "Start Round", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Record round" })).toBeVisible();
  const terrain = page.locator(".recorder-course");
  await expect(terrain).toHaveAttribute("data-mapped", "true");
  await expect(terrain.locator(".recorder-course__surface--green").first()).toBeVisible();
  await expect(terrain.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible();
  const rounds = await savedRounds(page);
  expect(rounds).toHaveLength(1);
  expect(rounds[0]).toMatchObject({ catalogCourseId: "relation-3570691", catalogLayout: "front", courseName: stanford, teeName: "", holeCount: 9 });
  expect(rounds[0].holes[0]).toMatchObject({ par: 6, yardage: null });
});

test("persists the full verified tee yardage array", async ({ page }, info) => {
  await page.goto("/#play");
  await page.getByRole("button", { name: "Start round" }).click();
  let captureTime = 0;
  async function capture(name: string) {
    const started = performance.now();
    await shot(page, info, name);
    captureTime += performance.now() - started;
  }
  const started = performance.now();
  await page.getByRole("button", { name: "Find a course" }).click();
  await page.getByRole("searchbox", { name: "Bay Area courses" }).fill("Baylands");
  const course = page.getByRole("button", { name: /Baylands Golf Links.*Verified Scorecard.*Mapped/ });
  await expect(course).toBeVisible();
  await capture("course-search");
  await course.click();
  await page.getByRole("radio", { name: "18 holes", exact: true }).check();
  await page.getByRole("radio", { name: "Black", exact: true }).check();
  const useCard = page.getByRole("button", { name: "Use scorecard" });
  await expect(useCard).toBeEnabled();
  await capture("verified-tee");
  await useCard.click();
  const startRound = page.getByRole("button", { name: "Start Round", exact: true });
  await expect(page.getByText("18 holes · Black")).toBeVisible();
  await capture("verified-round-setup");
  const setupTime = performance.now() - started - captureTime;
  const inspectStarted = performance.now();
  await page.getByText("Round options", { exact: true }).click();
  await page.getByText("Course card", { exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "Hole 1 yardage", exact: true })).toHaveValue("496");
  const inspectTime = performance.now() - inspectStarted;
  await startRound.click();
  await expect(page.getByRole("dialog", { name: "Record round" })).toBeVisible();
  const total = performance.now() - started - captureTime - inspectTime;
  console.log(`[course-workflow] ${info.project.name}: find → ready ${Math.round(setupTime)} ms (5 taps + 1 search); find → recorder ${Math.round(total)} ms (6 taps + 1 search; excludes screenshots and card inspection)`);
  const rounds = await savedRounds(page);
  expect(rounds).toHaveLength(1);
  expect(rounds[0]).toMatchObject({ catalogCourseId: "way-23631855", catalogLayout: "full", teeName: "Black", holeCount: 18 });
  expect(rounds[0].holes.map(({ yardage }) => yardage)).toEqual([496, 389, 524, 184, 368, 429, 335, 233, 554, 440, 411, 153, 510, 392, 143, 377, 231, 511]);
});

test("distinguishes identical course names and tees with separate published pars", async ({ page }) => {
  await page.goto("/#play");
  await page.getByRole("button", { name: "Start round" }).click();
  await page.getByRole("button", { name: "Find a course" }).click();
  const region = page.getByRole("combobox", { name: "Region" });
  await region.selectOption("AR");
  const search = page.getByRole("searchbox", { name: "Find a Course" });
  await search.fill("Centennial Valley");
  const rows = page.getByRole("list", { name: "Matching courses" }).getByRole("button");
  await expect(rows).toHaveCount(6);
  const labels = await rows.allTextContents();
  expect(new Set(labels).size).toBe(labels.length);

  await region.selectOption("KY");
  await search.fill("A. J. Jolly");
  await page.getByRole("button", { name: /A\. J\. Jolly Golf Course/ }).click();
  await page.getByRole("radio", { name: "Front nine", exact: true }).check();
  const men = page.getByRole("radio", { name: "Red · Men’s", exact: true });
  const women = page.getByRole("radio", { name: "Red · Women’s", exact: true });
  await men.check();
  await page.getByText("Hole Yardages", { exact: true }).click();
  const holeNine = page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "9", exact: true }) }).getByRole("cell").first();
  await expect(holeNine).toHaveText("5");
  await women.check();
  await expect(holeNine).toHaveText("6");
});

test("explains when a published scorecard is not available offline", async ({ page, context }) => {
  await page.goto("/#play");
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe("activated");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Start round" }).click();
  await page.getByRole("button", { name: "Find a course" }).click();
  await page.getByRole("searchbox", { name: "Bay Area courses" }).fill("Baylands");
  await page.getByRole("button", { name: /Baylands Golf Links.*Verified Scorecard/ }).click();
  await expect(page.getByText("Scorecard unavailable offline · Mapped Pars")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Unknown tee" })).toBeEnabled();
});

test("opens a saved pack offline, prints a hole, and keeps private prep notes", async ({ page, context }, info) => {
  await page.goto("/#play");
  await page.locator("summary").filter({ hasText: /^More$/ }).click();
  await page.getByRole("link", { name: "Courses", exact: true }).click();
  await page.getByRole("link", { name: "Yardage books" }).click();
  await page.getByRole("link", { name: new RegExp(stanford) }).click();
  await expect(page.getByRole("img", { name: "Mapped route for hole 1" })).toBeVisible();
  await expect(page.locator(".workspace-nav a[data-nav='play']")).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(/KB · Included with Pin/)).toBeVisible();
  await page.getByRole("button", { name: "Save offline pack" }).click();
  await expect(page.getByText(/Saved on device/)).toBeVisible();
  await page.getByRole("button", { name: "Hole 2", exact: true }).click();
  const map = page.getByRole("img", { name: "Mapped route for hole 2" });
  await expect(map).toBeVisible();
  await expect(map.locator(".hole-map-course")).toHaveCount(1);
  await expect(map.locator(".hole-map-wood").first()).toBeAttached();
  await expect(map.locator(".hole-map-tree .hole-tree-top")).toHaveAttribute("d", /^M-?[\d.]+ -?[\d.]+h0/);
  await expect(map.locator(".hole-pin circle").first()).toBeVisible();
  await expect(map.locator(".hole-target-yards")).toHaveText("465");
  await expect(page.getByRole("heading", { name: "Hazard carries" })).toBeVisible();
  await expect(page.getByText("No scores on this hole")).toBeVisible();
  const notesButton = page.getByRole("button", { name: "Private note", exact: true });
  const noteField = page.getByRole("textbox", { name: "Private note" });
  const closeNote = page.getByRole("dialog", { name: "Private note" }).getByRole("button", { name: "Close dialog" });
  await expect(noteField).toBeHidden();
  const camera = map.locator(".hole-camera");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(camera).toHaveAttribute("transform", "translate(0 0) scale(1.4)");
  await expect(map.locator(".hole-target-yards")).toHaveText("465");
  if (info.project.name.startsWith("Desktop")) {
    const box = (await map.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 20, { steps: 4 });
    await page.mouse.up();
    await expect(camera).not.toHaveAttribute("transform", "translate(0 0) scale(1.4)");
  } else {
    await map.evaluate((svg) => {
      const capture = svg.setPointerCapture;
      svg.setPointerCapture = () => undefined;
      const { left, top, width, height } = svg.getBoundingClientRect();
      const pointer = (event: string, pointerId: number, x: number) => svg.dispatchEvent(new PointerEvent(event, {
        bubbles: true, pointerId, pointerType: "touch", clientX: left + width / 2 + x, clientY: top + height / 2
      }));
      try {
        pointer("pointerdown", 1, -30);
        pointer("pointerdown", 2, 30);
        pointer("pointermove", 2, 60);
        pointer("pointerup", 2, 60);
        pointer("pointerup", 1, -30);
      } finally { svg.setPointerCapture = capture; }
    });
    await expect.poll(async () => Number((await camera.getAttribute("transform"))?.match(/scale\(([^)]+)\)/)?.[1])).toBeCloseTo(2.1);
  }
  await page.getByRole("button", { name: "Reset map" }).click();
  await expect(camera).toHaveAttribute("transform", "translate(0 0) scale(1)");
  if (info.project.name.startsWith("iPhone")) {
    const rail = page.locator(".hole-rail");
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(rail).toBeInViewport();
    await expect(rail.getByText("Green Center", { exact: true })).toBeVisible();
    await expect(page.locator(".hole-target")).toContainText("465");
    await expect(page.getByRole("heading", { name: stanford })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("group", { name: "Select hole" })).toBeInViewport({ ratio: 1 });
    await expect(map).toBeInViewport({ ratio: 0.75 });
    await page.getByRole("button", { name: "Hole details", exact: true }).click();
    await expect(page.getByRole("complementary", { name: "Hole details" })).toBeFocused();
    const swipe = (element: SVGElement, dx: number) => {
      const svg = element as SVGSVGElement;
      const capture = svg.setPointerCapture;
      svg.setPointerCapture = () => undefined;
      const { left, top, width, height } = svg.getBoundingClientRect();
      const send = (type: string, delta: number) => svg.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerId: 1, pointerType: "touch", clientX: left + width * .65 + delta, clientY: top + height / 2,
      }));
      try { send("pointerdown", 0); send("pointermove", dx); send("pointerup", dx); }
      finally { svg.setPointerCapture = capture; }
    };
    await map.evaluate(swipe, -80);
    const nextMap = page.getByRole("img", { name: "Mapped route for hole 3" });
    await expect(nextMap).toHaveAttribute("data-hole-swipe", "next");
    await nextMap.evaluate(swipe, 80);
    await expect(map).toHaveAttribute("data-hole-swipe", "previous");
  }
  await notesButton.click();
  await noteField.fill("Aim left from the tee");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Note saved")).toBeVisible();
  await closeNote.click();
  await page.getByRole("button", { name: "Previous hole" }).click();
  await notesButton.click();
  await expect(noteField).toHaveValue("");
  await closeNote.click();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe("activated");
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: "Next hole" }).click();
  await notesButton.click();
  await expect(noteField).toHaveValue("Aim left from the tee");
  if (info.project.name.startsWith("iPhone")) await shot(page, info, "yardage-details");
  await page.emulateMedia({ media: "print" });
  await expect(noteField).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await closeNote.click();
  await expect(page.getByRole("img", { name: "Mapped route for hole 2" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await shot(page, info, "yardage");
  await page.evaluate(() => { window.print = () => { document.body.dataset.printed = "yes"; }; });
  await page.getByRole("button", { name: "Print hole" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByText("© OpenStreetMap contributors")).toBeVisible();
  await expect(noteField).toBeHidden();
  await expect(page.getByRole("img", { name: "Mapped route for hole 2" })).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await page.getByText("Pre-round brief", { exact: true }).click();
  await page.getByRole("button", { name: "Prepare brief" }).click();
  await expect(page.getByText("Hole 2: Aim left from the tee")).toBeVisible();
  await page.getByRole("button", { name: "Remove offline pack" }).click();
  await expect(page.getByText(/Included with Pin/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Save offline pack" })).toBeEnabled();
});

test("pauses pre-round briefs during tournament recording", async ({ page }) => {
  await page.goto("/#play");
  await page.getByRole("button", { name: "Start round" }).click();
  await page.getByRole("textbox", { name: "Course name" }).fill("Tournament");
  await page.getByText("Round options", { exact: true }).click();
  await page.getByLabel("Tournament mode", { exact: false }).check();
  await page.getByRole("button", { name: "Start Round", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Record round" })).toBeVisible();
  await page.goto(book);
  await page.getByText("Pre-round brief", { exact: true }).click();
  await expect(page.getByText("Paused in tournament mode")).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare brief" })).toHaveCount(0);
});
