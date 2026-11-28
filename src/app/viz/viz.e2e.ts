import { expect, test } from "@playwright/test";
import { DEMO_JOURNAL, DEMO_PRACTICE, DEMO_ROUNDS } from "../../data/demo";

test("the gallery links measured rounds, signature holes, and course visits", async ({ page, context, hasTouch }, info) => {
  if (info.project.metadata.standalone) {
    await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  }
  await page.goto("/viz");
  await expect(page.getByRole("heading", { name: "Yardage book" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Choose visualization" }).getByRole("button")).toHaveCount(11);
  const capture = async (name: string) => {
    if (info.project.metadata.screenshots) {
      await page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled", scale: "css" });
    }
  };
  const chart = page.getByRole("slider", { name: "Select round on chart" });
  await expect(chart).toHaveAttribute("aria-valuemax", String(DEMO_ROUNDS.length - 1));
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-valuenow", "0");
  await chart.press("ArrowRight");
  await expect(chart).toHaveAttribute("aria-valuenow", "1");
  const terrain = page.getByRole("complementary", { name: "Terrain detail" });
  await expect(terrain).toContainText(DEMO_ROUNDS[1].courseName);
  await expect(terrain.getByText("Season average")).toBeVisible();
  await expect(terrain.getByText(String(DEMO_ROUNDS.length), { exact: true })).toBeVisible();
  const plot = chart.locator("svg");
  await expect(plot.locator(".viz-terrain-point:not([data-current])")).toHaveCount(DEMO_ROUNDS.length);
  await expect(plot.locator(".viz-terrain-ridge")).toHaveAttribute("d", /^M[^C]+C/);
  await chart.press("End");
  await expect(terrain.getByText(/^Trend · 30-day · n /)).toBeVisible();
  if (hasTouch) await plot.tap({ position: { x: 24, y: 85 } });
  else await plot.click({ position: { x: 24, y: 85 } });
  await expect(chart).not.toHaveAttribute("aria-valuenow", String(DEMO_ROUNDS.length - 1));
  await chart.press("End");
  await capture("season-terrain");
  const roundData = page.getByRole("button", { name: "Round data" });
  await roundData.click();
  await expect(roundData).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(DEMO_ROUNDS.length + 1);
  await roundData.click();
  await page.getByRole("button", { name: "See round signature" }).click();
  const signature = page.getByRole("slider", { name: "Select signature hole" });
  await signature.press("Home");
  await expect(signature).toHaveAttribute("aria-valuenow", "1");
  await signature.press("ArrowRight");
  await expect(signature).toHaveAttribute("aria-valuenow", "2");
  await expect(signature).toHaveAttribute("aria-valuetext", /^Hole 2:/);
  await signature.locator("svg").evaluate(async (svg) => {
    const { x, y, width, height } = svg.getBoundingClientRect();
    svg.dispatchEvent(new PointerEvent("pointermove", {
      bubbles: true, pointerId: 1, pointerType: "mouse", clientX: x + width / 2, clientY: y + height * .9
    }));
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await expect(signature).toHaveAttribute("aria-valuenow", "2");
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture("round-signature");
  await page.getByRole("button", { name: "Signature data" }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(DEMO_ROUNDS.at(-1)!.holeCount + 1);
  await page.getByRole("button", { name: "Course memory", exact: true }).click();
  await capture("course-memory");
  const hole = page.getByRole("slider", { name: "Select course hole" });
  await hole.press("Home");
  await hole.press("ArrowRight");
  await hole.press("ArrowRight");
  await expect(hole).toHaveAttribute("aria-valuenow", "3");
  await expect(page.getByText(/Hole 3 · Average to par/)).toBeVisible();
  const memory = page.getByRole("complementary", { name: "Selected hole" });
  await expect(memory.getByText("Best", { exact: true })).toBeVisible();
  await expect(memory.getByText("Worst", { exact: true })).toBeVisible();
  await expect(memory.getByRole("listitem")).toHaveCount(5);
  await page.getByRole("button", { name: "Hole data" }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(19);
  await page.getByLabel("Course layout").selectOption("1");
  await expect(page.getByRole("table")).toHaveCount(0);
});

test("compares distances, reads putting intervals, scrubs practice and saves a year", async ({ page, context }, info) => {
  if (info.project.metadata.standalone) await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await page.goto("/viz");
  const choose = (name: string) => page.getByRole("navigation", { name: "Choose visualization" }).getByRole("button", { name, exact: true }).click();
  await choose("Putting profile");
  const profile = page.getByRole("region", { name: "Putting profile" });
  const distance = profile.getByRole("slider", { name: "Distance", exact: true });
  const plot = profile.getByTestId("putting-plot");
  await expect(plot.locator(".viz-putting-curve")).toHaveAttribute("d", /^M[^C]+C/);
  await expect(plot.locator(".viz-putting-band")).toHaveAttribute("d", /^M[^C]+C.+L[^C]+C.+Z$/);
  await expect(plot.locator(".viz-putting-axis")).toContainText("14 ft");
  await distance.press("End");
  await expect(distance).toHaveAttribute("aria-valuetext", "12 ft");
  const attempts = DEMO_PRACTICE.flatMap(({ attempts }) => attempts);
  const ladder = attempts.filter(({ drillId, value }) => drillId === "drill-putting-ladder" && value === 12);
  await expect(profile).toContainText(`${ladder.filter(({ made }) => made !== null).length}/${ladder.length} outcomes recorded`);
  await profile.getByRole("button", { name: "On course" }).click();
  await expect(profile).toContainText("Holed in one");
  await expect(distance).toHaveAttribute("aria-valuetext", "Over 6 to 10 ft");
  const handle = async (selector: string) => plot.evaluate((svg, selector) => {
    const dot = svg.querySelector(selector)!;
    const point = new DOMPoint(Number(dot.getAttribute("cx")), 110).matrixTransform((svg as unknown as SVGSVGElement).getScreenCTM()!);
    return { x: point.x, y: point.y };
  }, selector);
  const from = await handle(".viz-putting-halo");
  const to = await handle(".viz-putting-point:nth-last-of-type(1)");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  await expect(distance).toHaveAttribute("aria-valuetext", "Over 20 ft");
  await expect(profile).toContainText("3+ putts");
  await profile.getByRole("button", { name: "Putting data" }).click();
  await expect(profile.getByRole("table")).toBeVisible();
  await choose("Distance atlas");
  await page.getByLabel("Compare with").selectOption("6i");
  await expect(page.getByRole("region", { name: "Distance atlas" })).toContainText("between medians");
  const atlas = page.getByRole("region", { name: "Distance atlas" });
  const six = atlas.getByRole("button", { name: /^6i,/ });
  await six.click();
  await expect(six).toHaveAttribute("aria-pressed", "true");
  await expect(atlas).toContainText("Gap to 7i");
  if (info.project.metadata.screenshots) await page.screenshot({ path: info.outputPath("distance-atlas.png"), animations: "disabled", scale: "css" });
  await choose("Wedge matrix");
  await page.getByRole("button", { name: /^SW, Half/ }).click();
  const wedges = attempts.filter(({ measurements }) => measurements.club === "SW" && measurements.swing === "Half");
  await expect(page.getByRole("region", { name: "Wedge matrix" })).toContainText(
    `${wedges.filter(({ measurements }) => typeof measurements.carry === "number").length}/${wedges.length} carry measurements`
  );
  await choose("Practice pulse");
  await page.getByRole("slider", { name: "Select attempt" }).press("Home");
  await expect(page.getByRole("slider", { name: "Select attempt" })).toHaveAttribute("aria-valuetext", /^Attempt 1 of 20:/);
  await choose("Golf year");
  const year = page.getByRole("region", { name: "Golf year" });
  expect(await year.locator(".viz-year-dial").evaluate((dial) => {
    const bounds = dial.getBoundingClientRect();
    return [...dial.querySelectorAll(".viz-year-month-label")].every((label) => {
      const rect = label.getBoundingClientRect();
      return rect.left >= bounds.left && rect.right <= bounds.right && rect.top >= bounds.top && rect.bottom <= bounds.bottom;
    });
  })).toBe(true);
  await year.getByRole("button", { name: "2025", exact: true }).click();
  const may = year.getByRole("button", { name: "May", exact: true });
  await may.press("Enter");
  await expect(may).toHaveAttribute("aria-pressed", "true");
  await expect(year).toContainText("scored holes");
  const january = year.getByRole("button", { name: "January", exact: true });
  await january.locator(".viz-year-sector").click();
  await expect(january).toHaveAttribute("aria-pressed", "true");
  await expect(may).toHaveAttribute("aria-pressed", "false");
  await expect(year.getByText("No recorded activity")).toBeVisible();
  await expect(year.locator(".viz-year-event").first()).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), year.getByRole("button", { name: "Save year PNG" }).click()]);
  expect(file.suggestedFilename()).toBe("pin-golf-year-2025.png");
});

test("practice completion shows the outcomes that were actually logged", async ({ page }, info) => {
  await page.goto("/#practice");
  await page.getByRole("region", { name: "Drill library" }).getByRole("button", { name: /^Putting ladder/ }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("button", { name: "Made", exact: true }).click();
  await page.getByRole("button", { name: "Missed", exact: true }).click();
  await page.getByRole("button", { name: "Made", exact: true }).click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const pulse = page.getByRole("dialog", { name: "Practice complete" }).getByRole("region", { name: "Practice pulse" });
  await expect(pulse).toContainText("2 of 3 recorded outcomes were successes");
  await expect(pulse.locator(".viz-practice-beat[data-outcome='made']")).toHaveCount(2);
  await expect(pulse.locator(".viz-practice-beat[data-outcome='missed']")).toHaveCount(1);
  const attempt = pulse.getByRole("slider", { name: "Select attempt" });
  for (const label of ["100%", "50%", "0%"]) await expect(attempt.getByText(label, { exact: true })).toBeVisible();
  await attempt.press("Home");
  await expect(attempt).toHaveAttribute("aria-valuetext", "Attempt 1 of 3: Success");
  await attempt.press("End");
  if (info.project.metadata.screenshots) await page.screenshot({ path: info.outputPath("practice-pulse.png"), animations: "disabled", scale: "css" });
  await pulse.getByRole("button", { name: "Attempt data" }).click();
  await expect(pulse.getByRole("table").getByRole("row")).toHaveCount(4);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog", { name: "Practice complete" })).not.toBeVisible();
});

test("selects compass directions on the plot and traces a miss to its round", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/viz");
  await page.getByRole("navigation", { name: "Choose visualization" }).getByRole("button", { name: "Miss compass" }).click();
  const compass = page.getByRole("region", { name: "Miss compass" });
  const right = compass.getByRole("button", { name: /^Right, \d+ misses, \d+%$/ });
  await right.press("Space");
  await expect(right).toHaveAttribute("aria-pressed", "true");
  await expect(compass.getByText(/^Right · \d+ of \d+ misses$/)).toBeVisible();
  await expect(right).toHaveCSS("animation-name", "none");
  const other = compass.getByRole("button", { name: /^Other,/ });
  await other.click();
  await expect(other).toHaveAttribute("aria-pressed", "true");
  await compass.getByRole("button", { name: "Approach data" }).click();
  await expect(compass.getByRole("table", { name: "Approach data" })).toBeVisible();
  await compass.getByRole("link").first().click();
  await expect(page).toHaveURL(/#demo\?round=demo-round-/);
});

test("scrubs and pans the timeline, then opens a gallery journal entry", async ({ page, context }, info) => {
  if (info.project.metadata.standalone) {
    await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/viz");
  await page.getByRole("navigation", { name: "Choose visualization" }).getByRole("button", { name: "Performance timeline" }).click();
  const timeline = page.getByRole("region", { name: "Performance timeline" });
  const scrub = timeline.getByRole("slider", { name: "Select activity" });
  const pan = timeline.getByRole("slider", { name: "Pan time window" });
  await expect(pan).toHaveValue("100");
  const overview = timeline.getByTestId("timeline-overview");
  await overview.scrollIntoViewIfNeeded();
  const box = (await overview.boundingBox())!;
  await page.mouse.move(box.x + box.width * .9, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .23, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(pan).not.toHaveValue("100");
  const zoom = timeline.getByRole("slider", { name: "Zoom time window" });
  const zoomBefore = await zoom.inputValue();
  await zoom.press("ArrowLeft");
  await expect(zoom).not.toHaveValue(zoomBefore);
  const plot = timeline.getByTestId("timeline-plot");
  const before = await scrub.inputValue();
  await plot.scrollIntoViewIfNeeded();
  const surface = (await plot.boundingBox())!;
  await page.mouse.move(surface.x + surface.width * .8, surface.y + 90);
  await page.mouse.down();
  await page.mouse.move(surface.x + 70, surface.y + 90, { steps: 5 });
  await page.mouse.up();
  await expect(scrub).not.toHaveValue(before);
  await scrub.press("Home");
  await expect(scrub).toHaveValue("0");
  await scrub.press("ArrowRight");
  await expect(scrub).toHaveValue("1");
  await timeline.getByLabel("Activity type").selectOption("journal");
  const latest = [...DEMO_JOURNAL].sort((a, b) => a.date.localeCompare(b.date)).at(-1)!;
  await expect(scrub).toHaveAttribute("aria-valuetext", new RegExp(latest.title));
  await scrub.press("Enter");
  await expect(page.getByRole("dialog", { name: latest.title })).toBeVisible();
});
