import { expect, test, type Page, type TestInfo } from "@playwright/test";
import type { BackupPayload, Round } from "../src/domain/types";

test.use({ serviceWorkers: "block" });

test.beforeEach(async ({ context }, info) => {
  if (!info.project.metadata.standalone) return;
  await context.addInitScript(() => {
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const result = match(query);
      if (query === "(display-mode: standalone)") Object.defineProperty(result, "matches", { value: true });
      return result;
    };
  });
});

async function shot(page: Page, info: TestInfo, name: string) {
  const folder = process.env.PIN_AI_SCREENSHOTS;
  if (!folder || !/^(iPhone 15|Desktop Safari) (light|dark)$/.test(info.project.name)) return;
  const size = info.project.name.startsWith("iPhone") ? "390" : "1440";
  const mode = info.project.name.endsWith("light") ? "light" : "dark";
  await page.screenshot({ path: `${folder}/${name}-${size}-${mode}.png`, animations: "disabled", scale: "css" });
}

async function seed(page: Page, state: "active" | "complete" | "tournament") {
  const date = new Date().toISOString();
  const complete = state === "complete";
  const tournament = state === "tournament";
  const round: Round = {
    id: "ai-round", courseId: null, courseName: "Private Pines", teeId: null, teeName: "", holeCount: 9,
    startedAt: date, completedAt: complete ? date : null, status: complete ? "complete" : "in-progress",
    classification: tournament ? "tournament" : "casual", tournamentMode: tournament,
    templateId: "essential", templateName: "Essential", templateFields: [], notes: "PRIVATE ROUND NOTE", tags: [],
    createdAt: date, updatedAt: date,
    holes: Array.from({ length: 9 }, (_, index) => ({
      number: index + 1, par: null, score: complete ? 4 : null, played: complete, yardage: null, putts: complete ? 2 : null,
      penalties: null, fairway: null, greenInRegulation: null, approachMiss: null, customValues: {}, note: ""
    }))
  };
  const backup: BackupPayload = {
    format: "pin-local-backup", version: 2, exportedAt: date,
    data: { rounds: [round], aggregateRounds: [], courses: [], templates: [], routines: [], practiceSessions: [], journalEntries: [],
      preferences: [], settings: [] }
  };
  await page.goto("/#settings");
  await page.getByText("Data", { exact: true }).click();
  await page.getByRole("button", { name: "Backup & restore" }).click();
  const restore = page.getByRole("dialog", { name: "Backup & restore" });
  await restore.getByLabel("Pin JSON Backup").setInputFiles({ name: "ai.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await restore.getByRole("button", { name: "Replace Local Data with Backup" }).click();
  await expect(page.getByText("Backup restored.")).toBeVisible();
}

const endpoint = "https://generativelanguage.googleapis.com/**";
function gemini(value: unknown) { return { candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] }; }

test("configures the default provider, tests once, and removes its local key", async ({ page }, info) => {
  let requests = 0;
  await page.route(endpoint, async (route) => {
    requests++;
    expect(route.request().headers()["x-goog-api-key"]).toBe("pin-test-key");
    await route.fulfill({ json: gemini({ ready: true }), headers: { "access-control-allow-origin": "*" } });
  });
  await page.goto("/#settings");
  await page.getByText("Preferences", { exact: true }).click();
  const row = page.getByRole("button", { name: /Intelligence Off/ });
  await row.click();
  const settings = page.getByRole("dialog", { name: "Intelligence" });
  await expect(settings.getByRole("switch", { name: "Use AI" })).not.toBeChecked();
  await expect(settings.getByRole("combobox", { name: "Provider", exact: true })).toHaveValue("gemini");
  await expect(settings.getByRole("link", { name: /Get API key/ })).toHaveAttribute("href", "https://aistudio.google.com/apikey");
  expect(await settings.getByLabel("API key").evaluate((input) => parseInt(getComputedStyle(input).fontSize))).toBeGreaterThanOrEqual(16);
  await shot(page, info, "settings");
  await settings.getByRole("switch", { name: "Use AI" }).check();
  await settings.getByLabel("API key").fill("pin-test-key");
  await settings.getByRole("button", { name: "Agree and save key" }).click();
  await settings.getByRole("button", { name: "Test connection" }).click();
  await expect(settings.getByText("Connection verified.")).toBeVisible();
  await expect(settings.getByText("1 request today")).toBeVisible();
  expect(requests).toBe(1);
  await shot(page, info, "connection");
  await page.reload();
  await page.getByText("Preferences", { exact: true }).click();
  await page.getByRole("button", { name: /Intelligence On/ }).click();
  await settings.getByRole("button", { name: "Remove key" }).click();
  await expect(settings.getByLabel("API key")).toBeEmpty();
  await expect(settings.getByRole("button", { name: "Test connection" })).toHaveCount(0);
});

test("edits a local Quick note and saves only on confirmation", async ({ page }, info) => {
  await seed(page, "active");
  await page.goto("/#focus");
  await page.getByRole("button", { name: "Quick note" }).click();
  const note = page.getByRole("dialog", { name: "Quick note" });
  await expect(note.getByLabel("Allow cloud parsing for this note")).toHaveCount(0);
  await note.getByRole("textbox", { name: "Note", exact: true }).fill("Hole 3, scored 5 and took two putts. No GIR.");
  await shot(page, info, "quick-note");
  await note.getByRole("button", { name: "Prepare draft" }).click();
  await expect(note.getByRole("heading", { name: "Review draft" })).toBeFocused();
  await expect(note.getByRole("spinbutton", { name: "Score" })).toHaveValue("5");
  await expect(note.getByRole("spinbutton", { name: "Putts" })).toHaveValue("2");
  await expect(note.getByText("No GIR", { exact: true })).toBeVisible();
  await note.getByText("Other stats", { exact: false }).click();
  await expect(note.getByLabel("Green in regulation")).toHaveValue("false");
  await note.getByText("Other stats", { exact: false }).click();
  await note.getByRole("spinbutton", { name: "Score" }).fill("6");
  await note.getByRole("textbox", { name: "Title" }).fill("Course notes");
  await shot(page, info, "draft");
  await note.getByRole("button", { name: "Confirm and save" }).click();
  await page.getByRole("link", { name: "View Journal" }).click();
  await expect(page.getByRole("button", { name: /Course notes/ })).toBeVisible();
});

test("shows an evidence-only Focus rationale and weekly recap", async ({ page }, info) => {
  await seed(page, "complete");
  let providerRequests = 0;
  await page.route(endpoint, async (route) => { providerRequests++; await route.abort(); });
  await page.getByText("Preferences", { exact: true }).click();
  await page.getByRole("button", { name: /Intelligence Off/ }).click();
  const settings = page.getByRole("dialog", { name: "Intelligence" });
  await settings.getByRole("switch", { name: "Use AI" }).check();
  await expect(settings.getByLabel("API key")).toBeEmpty();
  await settings.getByRole("button", { name: "Close dialog" }).click();
  await page.goto("/#focus");
  await page.getByRole("button", { name: /Fewer three-putts/ }).click();
  await page.getByRole("button", { name: "Start focus" }).click();
  await page.getByRole("button", { name: "Why this focus" }).click();
  const why = page.getByRole("dialog", { name: "Focus rationale" });
  await expect(why.getByText("20 · 30 · 40 ft", { exact: false })).toBeVisible();
  await shot(page, info, "rationale");
  await why.getByRole("button", { name: "Why this practice" }).click();
  await expect(page.getByRole("dialog", { name: "Practice rationale" }).getByText("Measure distance left", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Recap", exact: true }).click();
  const recap = page.getByRole("dialog", { name: "Recap" });
  await recap.getByRole("button", { name: "Prepare recap" }).click();
  const rounds = recap.getByRole("term").filter({ hasText: /^Rounds$/ });
  await expect(rounds).toBeVisible();
  await expect(rounds.locator("+ dd > span")).toHaveText("1");
  await expect(rounds.locator("+ dd > small")).toHaveText("9 holes");
  await expect(recap.getByText("PRIVATE ROUND NOTE", { exact: false })).toHaveCount(0);
  await expect(recap.getByRole("button", { name: /^(Copy|Share) recap$/ })).toBeVisible();
  expect(providerRequests).toBe(0);
  await shot(page, info, "recap");
});

test("hides AI tools and pauses connection tests during tournament recording", async ({ page }) => {
  await seed(page, "tournament");
  await page.goto("/#focus");
  await expect(page.getByText("Focus paused during tournament play.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Quick note" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Recap" })).toHaveCount(0);
  await page.goto("/#settings");
  await page.getByText("Preferences", { exact: true }).click();
  await page.getByRole("button", { name: /Intelligence Off/ }).click();
  const settings = page.getByRole("dialog", { name: "Intelligence" });
  await settings.getByRole("switch", { name: "Use AI" }).check();
  await settings.getByLabel("API key").fill("pin-test-key");
  await settings.getByRole("button", { name: "Agree and save key" }).click();
  await expect(settings.getByRole("button", { name: "Test connection" })).toBeDisabled();
});
