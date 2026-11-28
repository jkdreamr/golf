import { expect, test, type Page, type TestInfo } from "@playwright/test";
import type { Round } from "../src/domain/types";

const stanford = "Stanford University Golf Course";
const book = "/#yardage?course=relation-3570691";

test.beforeEach(({}, info) => {
  test.skip(!/^(Desktop Safari|iPhone 15) (light|dark)$/.test(info.project.name), "Bay Area pilot WebKit matrix");
});

async function shot(page: Page, info: TestInfo, name: string) {
  const folder = process.env.PIN_COURSE_SCREENSHOTS;
  if (folder) await page.screenshot({ path: `${folder}/${name}-${info.project.name.replaceAll(" ", "-")}.png`, scale: "css" });
}

test("confirms the catalog scorecard before recording and freezes the submitted data", async ({ page }, info) => {
  await page.goto("/#record");
  await page.getByRole("button", { name: "Record a Round" }).click();
  await page.getByRole("button", { name: "Find a course" }).click();
  const search = page.getByRole("searchbox", { name: "Bay Area courses" });
  await search.fill("the old course");
  await expect(page.getByText("No matching courses")).toBeVisible();
  await search.fill("stanford");
  await page.getByRole("button", { name: new RegExp(stanford) }).click();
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
  await expect(page.getByRole("spinbutton", { name: "Hole 1 par", exact: true })).not.toHaveValue("");
  await expect(page.getByRole("spinbutton", { name: "Hole 1 yardage", exact: true })).toHaveValue("");
  await page.getByRole("spinbutton", { name: "Hole 1 par", exact: true }).fill("6");
  await page.getByRole("button", { name: "Start Round", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Record round" })).toBeVisible();
  const rounds = await page.evaluate(() => new Promise<Round[]>((resolve, reject) => {
    const db = indexedDB.open("pin-local");
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const connection = db.result;
      const request = connection.transaction("rounds").objectStore("rounds").getAll();
      request.onerror = () => { connection.close(); reject(request.error); };
      request.onsuccess = () => { connection.close(); resolve(request.result); };
    };
  }));
  expect(rounds).toHaveLength(1);
  expect(rounds[0]).toMatchObject({ catalogCourseId: "relation-3570691", catalogLayout: "front", courseName: stanford, teeName: "", holeCount: 9 });
  expect(rounds[0].holes[0]).toMatchObject({ par: 6, yardage: null });
});

test("opens a saved pack offline, prints a hole, and keeps private prep notes", async ({ page, context }, info) => {
  await page.goto("/#courses");
  await page.getByRole("link", { name: "Yardage books" }).click();
  await page.getByRole("link", { name: new RegExp(stanford) }).click();
  await expect(page.getByRole("img", { name: "Mapped route for hole 1" })).toBeVisible();
  await expect(page.getByText(/KB · Included with Pin/)).toBeVisible();
  await page.getByRole("button", { name: "Save offline pack" }).click();
  await expect(page.getByText(/Saved on device/)).toBeVisible();
  await page.getByRole("button", { name: "Hole 2", exact: true }).click();
  const map = page.getByRole("img", { name: "Mapped route for hole 2" });
  await expect(map).toBeVisible();
  await expect(map.locator(".hole-map-course")).toHaveCount(1);
  await expect(map.locator(".hole-map-wood").first()).toBeAttached();
  await expect(page.getByRole("heading", { name: "Hazard carries" })).toBeVisible();
  await expect(page.getByText("No scores on this hole")).toBeVisible();
  const camera = map.locator(".hole-camera");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(camera).toHaveAttribute("transform", "translate(0 0) scale(1.4)");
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
    await expect(rail).toBeInViewport();
    await expect(rail.getByText("Center", { exact: true })).toBeVisible();
    expect((await map.boundingBox())?.height).toBeGreaterThanOrEqual(844);
    await page.getByRole("button", { name: "Details", exact: true }).click();
    await expect(page.getByRole("complementary", { name: "Hole details" })).toBeFocused();
  }
  await page.getByLabel("Private note").fill("Aim left from the tee");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Note saved")).toBeVisible();
  await page.getByRole("button", { name: "Previous hole" }).click();
  await expect(page.getByLabel("Private note")).toHaveValue("");
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe("activated");
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: "Next hole" }).click();
  await expect(page.getByLabel("Private note")).toHaveValue("Aim left from the tee");
  await expect(page.getByRole("img", { name: "Mapped route for hole 2" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await shot(page, info, "yardage");
  if (info.project.name.startsWith("iPhone") && process.env.PIN_COURSE_SCREENSHOTS) {
    await page.getByLabel("Private note").scrollIntoViewIfNeeded();
    await shot(page, info, "yardage-details");
  }
  await page.evaluate(() => { window.print = () => { document.body.dataset.printed = "yes"; }; });
  await page.getByRole("button", { name: "Print hole" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByText("© OpenStreetMap contributors")).toBeVisible();
  await expect(page.getByLabel("Private note")).toBeHidden();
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
  await page.goto("/#record");
  await page.getByRole("button", { name: "Record a Round" }).click();
  await page.getByRole("textbox", { name: "Course name" }).fill("Tournament");
  await page.getByLabel("Tournament mode", { exact: false }).check();
  await page.getByRole("button", { name: "Start Round", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Record round" })).toBeVisible();
  await page.goto(book);
  await page.getByText("Pre-round brief", { exact: true }).click();
  await expect(page.getByText("Paused in tournament mode")).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare brief" })).toHaveCount(0);
});
