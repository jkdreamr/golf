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

async function setModelAvailability(page: Page, status: "available" | "unavailable") {
  await page.addInitScript((availability) => {
    Object.defineProperty(window, "LanguageModel", { configurable: true, value: { availability: async () => availability } });
  }, status);
}

test("shows simplified key-free Intelligence settings with ChatGPT handoff", async ({ page }, info) => {
  await setModelAvailability(page, "unavailable");
  const opened: string[] = [];
  await page.context().route("https://chatgpt.com/**", (route) => {
    opened.push(route.request().url());
    return route.fulfill({ body: "ChatGPT destination", contentType: "text/plain" });
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      writeText: async (text: string) => {
        await Promise.resolve();
        document.documentElement.dataset.copiedPrompt = text;
        document.documentElement.dataset.copiedAt = String(performance.now());
      }
    } });
    const open = window.open.bind(window);
    window.open = (...args) => {
      document.documentElement.dataset.openedAt = String(performance.now());
      return open(...args);
    };
  });
  await seed(page, "complete");
  await shot(page, info, "settings-home");
  await page.getByText("Preferences", { exact: true }).click();
  const row = page.getByRole("button", { name: /Intelligence Unavailable/ });
  await row.click();
  const settings = page.getByRole("dialog", { name: "Intelligence" });
  await expect(settings.getByRole("switch", { name: "Use on-device AI" })).not.toBeChecked();
  await expect(settings.getByRole("switch", { name: "Use on-device AI" })).toBeDisabled();
  await expect(settings.getByLabel("API key")).toHaveCount(0);
  await expect(settings.getByRole("combobox", { name: "Provider", exact: true })).toHaveCount(0);
  await expect(settings.getByRole("combobox", { name: "ChatGPT handoff" })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Copy prompt" })).toBeVisible();
  const copyAndOpen = settings.getByRole("button", { name: "Copy & open ChatGPT" });
  await expect(copyAndOpen).toBeEnabled();
  expect(await settings.getByRole("combobox", { name: "ChatGPT handoff" }).evaluate((el) => parseInt(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  await shot(page, info, "intelligence-settings");

  await settings.getByText("Review summary", { exact: true }).click();
  await expect(settings.getByRole("heading", { name: "Observed results" })).toBeVisible();
  await expect(settings.getByText("36 gross strokes", { exact: false })).toBeVisible();
  await expect(settings.getByRole("heading", { name: "Definitions" })).toBeVisible();
  await expect(settings.getByRole("heading", { name: "Limits" })).toBeVisible();
  await expect(settings.getByRole("textbox")).toHaveCount(0);
  await shot(page, info, "handoff-summary");
  await settings.getByText("Review summary", { exact: true }).click();
  expect(opened).toEqual([]);
  await settings.getByRole("button", { name: "Copy prompt" }).click();
  await expect(settings.getByRole("status").filter({ hasText: "Prompt copied" })).toBeVisible();
  expect(opened).toEqual([]);
  const [popup] = await Promise.all([page.waitForEvent("popup"), copyAndOpen.click()]);
  await expect(popup.getByText("ChatGPT destination")).toBeVisible();
  expect(opened).toEqual(["https://chatgpt.com/"]);
  const { copiedPrompt, copiedAt, openedAt } = await page.locator("html").evaluate((el) => el.dataset);
  expect(copiedPrompt).toContain("Summarize my season for my coach.");
  expect(copiedPrompt).toContain('"results"');
  expect(copiedPrompt).not.toMatch(/PRIVATE ROUND NOTE|Private Pines|two short sentences|no comma lists/i);
  expect(Number(openedAt)).toBeGreaterThanOrEqual(Number(copiedAt));
  if (process.env.PIN_AI_SCREENSHOTS) console.log(`handoff ${info.project.name}: 1 tap, copy completion to open dispatch ${(Number(openedAt) - Number(copiedAt)).toFixed(2)} ms (clipboard and destination mocked)`);
  await popup.close();
});

test("persists on-device opt-in when the browser supports the model", async ({ page }) => {
  await setModelAvailability(page, "available");
  await page.goto("/#settings");
  await page.getByText("Preferences", { exact: true }).click();
  await page.getByRole("button", { name: /Intelligence Off/ }).click();
  const settings = page.getByRole("dialog", { name: "Intelligence" });
  await settings.getByRole("switch", { name: "Use on-device AI" }).check();
  await expect(settings.getByRole("switch", { name: "Use on-device AI" })).toBeChecked();
  await page.reload();
  await page.getByText("Preferences", { exact: true }).click();
  await expect(page.getByRole("button", { name: /Intelligence On/ })).toBeVisible();
});

test("migrates legacy stored API keys safely and shows a one-time notice", async ({ page }, info) => {
  await setModelAvailability(page, "unavailable");
  await page.goto("/#home");
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const del = indexedDB.deleteDatabase("pin-intelligence");
      del.onsuccess = () => resolve();
      del.onerror = () => reject(del.error);
    });
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open("pin-intelligence", 10);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore("config", { keyPath: "id" });
        db.createObjectStore("credentials", { keyPath: "id" });
        db.createObjectStore("usage", { keyPath: "id" });
        db.createObjectStore("cache", { keyPath: "id" });
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(["config", "credentials"], "readwrite");
        tx.objectStore("config").put({ id: "device", enabled: true, preferred: "gemini", allowPaidFallback: false });
        tx.objectStore("credentials").put({ id: "gemini", key: "legacy-secret-key" });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  });

  await page.goto("/#settings");
  await expect(page.getByText(/Saved API keys were removed for security/)).toHaveCount(1);
  await shot(page, info, "key-migration-notice");
  await page.getByText("Preferences", { exact: true }).click();
  await page.getByRole("button", { name: /Intelligence Unavailable/ }).click();
  const settings = page.getByRole("dialog", { name: "Intelligence" });
  const deviceToggle = settings.getByRole("switch", { name: "Use on-device AI" });
  await expect(deviceToggle).toBeDisabled();
  await expect(deviceToggle).not.toBeChecked();
  await expect(settings.getByText(/Saved API keys were removed for security/)).toHaveCount(0);
  await settings.getByRole("button", { name: "Close dialog" }).click();

  const storeNames = await page.evaluate(async () => {
    return await new Promise<string[]>((resolve, reject) => {
      const req = indexedDB.open("pin-intelligence");
      req.onsuccess = () => {
        const names = Array.from(req.result.objectStoreNames).sort();
        req.result.close();
        resolve(names);
      };
      req.onerror = () => reject(req.error);
    });
  });
  expect(storeNames).toEqual(["cache", "config"]);

  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByText(/Saved API keys were removed for security/)).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/Saved API keys were removed for security/)).toHaveCount(0);
});

test("edits a local Quick note and saves only on confirmation", async ({ page }) => {
  await seed(page, "active");
  await page.goto("/#focus");
  await page.getByRole("button", { name: "Quick note" }).click();
  const note = page.getByRole("dialog", { name: "Quick note" });
  await expect(note.getByLabel("Allow cloud parsing for this note")).toHaveCount(0);
  await note.getByRole("textbox", { name: "Note", exact: true }).fill("Hole 3, scored 5 and took two putts. No GIR.");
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
  await note.getByRole("button", { name: "Confirm and save" }).click();
  await page.getByRole("link", { name: "View Journal" }).click();
  await expect(page.getByRole("button", { name: /Course notes/ })).toBeVisible();
});

test("shows an evidence-only Focus rationale and weekly recap without network calls", async ({ page }) => {
  await setModelAvailability(page, "available");
  await seed(page, "complete");
  await page.getByText("Preferences", { exact: true }).click();
  await page.getByRole("button", { name: /Intelligence Off/ }).click();
  const settings = page.getByRole("dialog", { name: "Intelligence" });
  await settings.getByRole("switch", { name: "Use on-device AI" }).check();
  await settings.getByRole("button", { name: "Close dialog" }).click();
  await page.goto("/#focus");
  await page.getByRole("button", { name: /Fewer three-putts/ }).click();
  await page.getByRole("button", { name: "Start focus" }).click();
  await page.getByRole("button", { name: "Why this focus" }).click();
  const why = page.getByRole("dialog", { name: "Focus rationale" });
  await expect(why.getByText("20 · 30 · 40 ft", { exact: false })).toBeVisible();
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
});

test("hides AI tools and ChatGPT handoff during tournament recording", async ({ page }) => {
  await seed(page, "tournament");
  await page.goto("/#focus");
  await expect(page.getByText("Focus paused during tournament play.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Quick note" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Recap" })).toHaveCount(0);
  await page.goto("/#settings");
  await page.getByText("Preferences", { exact: true }).click();
  await page.getByRole("button", { name: /Intelligence Paused/ }).click();
  const settings = page.getByRole("dialog", { name: "Intelligence" });
  await expect(settings.getByText("Tournament mode · Paused")).toBeVisible();
  await expect(settings.getByRole("combobox", { name: "ChatGPT handoff" })).toHaveCount(0);
});
