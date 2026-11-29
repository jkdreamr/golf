// @vitest-environment node
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../data/database";
import { createRound, finishRound, saveHole } from "../../data/rounds";
import { buildChatGptHandoff, CHATGPT_BASE_URL } from "../ask-pin";
import { evaluateGoal } from "../goals";
import { ai, testOnDeviceModel } from "./service";
import {
  aiDb, dismissKeyMigrationNotice, hasPendingKeyMigrationNotice,
  IntelligenceDb, readConfig, updateIntelligence
} from "./storage";
import { applyNoteDraft, emptyHole, localNote, type NoteDraft } from "./note";

const addRound = (tournamentMode = false) => createRound({ courseName: "Private Pines", holeCount: 9, tournamentMode });
const hole = { ...emptyHole(1), score: 5, putts: 0, greenInRegulation: false };

function stubChromeModel(responses: unknown[]) {
  let index = 0;
  const prompt = vi.fn(async () => JSON.stringify(responses[Math.min(index++, responses.length - 1)]));
  const destroy = vi.fn();
  const create = vi.fn(async () => ({ prompt, destroy }));
  const availability = vi.fn(async () => "available");
  vi.stubGlobal("LanguageModel", { availability, create });
  return { availability, create, prompt, destroy };
}

beforeEach(async () => {
  await Promise.all([
    db.rounds.clear(),
    db.aggregateRounds.clear(),
    db.journalEntries.clear(),
    aiDb.config.clear(),
    aiDb.cache.clear()
  ]);
});
afterEach(() => vi.unstubAllGlobals());

describe("Pin Intelligence (on-device + deterministic local)", () => {
  it("defaults to local deterministic output and never makes network fetch calls", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const text = "Hole 1, scored 5, zero putts, no GIR.";
    expect(localNote(text).holes).toEqual([hole]);
    expect((await ai.parseNote(text)).state).toBe("off");

    await updateIntelligence({ enabled: true });
    const result = await ai.parseNote(text, { allowCloudText: true });
    expect(result.source).toBe("local");
    expect(result.state).toBe("unavailable");
    expect(result.value?.journal?.body).toBe(text);
    expect(result.value?.holes).toEqual([hole]);
    expect(send).not.toHaveBeenCalled();
  });

  it("uses Chrome on-device Prompt API when supported, caches results, and invalidates on data change", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const chrome = stubChromeModel([
      { order: ["scoring", "penalties"] },
      { order: ["scoring", "penalties"] }
    ]);
    await updateIntelligence({ enabled: true });

    const round = await addRound();
    await saveHole(round.id, 0, { score: 5, putts: 0, penalties: 0 });
    await finishRound(round.id);

    const [first, concurrent] = await Promise.all([ai.roundStory(round.id), ai.roundStory(round.id)]);
    expect(first.source).toBe("chrome");
    expect(first.state).toBe("generated");
    expect(concurrent.source).toBe("chrome");
    expect(first.value).toMatch(/5 strokes across 1 scored hole.+0 penalty strokes across 1 hole/);
    expect(chrome.prompt).toHaveBeenCalledTimes(1);
    expect(chrome.destroy).toHaveBeenCalledTimes(1);

    const cached = await ai.roundStory(round.id);
    expect(cached.state).toBe("cached");
    expect(chrome.prompt).toHaveBeenCalledTimes(1);

    await saveHole(round.id, 0, { score: 6 });
    const changed = await ai.roundStory(round.id);
    expect(changed.state).toBe("generated");
    expect(changed.value).toContain("6 strokes");
    expect(chrome.prompt).toHaveBeenCalledTimes(2);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects unverified narrative IDs, malformed filters, and invented hole stats", async () => {
    stubChromeModel([
      { order: ["invented"] },
      { kind: "lesson", text: "injected word", from: "2025-02-30", through: null },
      { holes: [{ ...hole, hole: 4 }], journalKind: "note" },
      { holes: [{ ...hole, putts: 3 }], journalKind: "note" }
    ]);
    await updateIntelligence({ enabled: true });

    const focus = evaluateGoal("three-putts", [], [], new Date());
    expect(await ai.focusRationale(focus)).toMatchObject({
      state: "unavailable",
      source: "local",
      value: expect.stringContaining("20 · 30 · 40 ft")
    });
    expect((await ai.searchToFilters("lessons about wedge")).value).toMatchObject({ kind: "lesson", text: "wedge" });

    for (const text of ["Hole 1, scored 5, zero putts, no GIR.", "Hole 1, scored five, zero putts, no GIR."]) {
      const draft = await ai.parseNote(text);
      expect(draft.state).toBe("unavailable");
      expect(draft.source).toBe("local");
      expect(draft.value?.holes).toEqual([hole]);
    }
  });

  it("disables all AI operations and model checks during tournament recording", async () => {
    const chrome = stubChromeModel([{ ready: true }]);
    await updateIntelligence({ enabled: true });
    const tournament = await addRound(true);
    const focus = evaluateGoal("three-putts", [], [], new Date());

    const results = await Promise.all([
      ai.parseNote("Hello"),
      ai.roundStory(tournament.id),
      ai.searchToFilters("last week"),
      ai.recap({ from: "2025-01-01", through: "2025-12-31", period: "season" }),
      ai.focusRationale(focus)
    ]);
    expect(new Set(results.map(({ state }) => state))).toEqual(new Set(["tournament"]));
    await expect(testOnDeviceModel()).rejects.toThrow(/tournament/);
    await expect(applyNoteDraft({ id: "draft", roundId: tournament.id, draft: { holes: [hole], journal: null } })).rejects.toThrow(/tournament/);
    expect(chrome.prompt).not.toHaveBeenCalled();
  });

  it("confirms an edited draft atomically without overwriting a recorded value", async () => {
    const round = await addRound();
    const draft: NoteDraft = { holes: [hole], journal: { kind: "note", title: "Tempo", body: "Under the trees" } };
    expect(await db.journalEntries.count()).toBe(0);
    await saveHole(round.id, 0, { score: 7 });
    await expect(applyNoteDraft({ id: "draft", roundId: round.id, draft })).rejects.toThrow(/already has a different value/);
    expect(await db.journalEntries.count()).toBe(0);
    expect((await db.rounds.get(round.id))?.holes[0].putts).toBeNull();
    draft.holes[0] = { ...hole, score: null };
    const input = { id: "draft", roundId: round.id, draft };
    await applyNoteDraft(input);
    await applyNoteDraft(input);
    expect(await db.journalEntries.count()).toBe(1);
    expect((await db.journalEntries.get("draft"))?.roundId).toBe(round.id);
    expect((await db.rounds.get(round.id))?.holes[0]).toMatchObject({ score: 7, putts: 0, greenInRegulation: false, par: null });
  });

  it("migrates away legacy browser-stored API keys safely and flags a one-time notice", async () => {
    const name = `pin-intelligence-legacy-${crypto.randomUUID()}`;
    const legacy = new Dexie(name);
    legacy.version(1).stores({ config: "id", credentials: "id", usage: "id", cache: "id,provider,expiresAt" });
    await legacy.open();
    await legacy.table("config").put({ id: "device", enabled: true, preferred: "gemini", allowPaidFallback: true });
    await legacy.table("credentials").bulkPut([
      { id: "gemini", key: "legacy-gemini-secret" },
      { id: "openai", key: "legacy-openai-secret" }
    ]);
    await legacy.table("usage").put({ id: "gemini", day: "2025-01-01", requests: 4, quota: { remaining: null, window: null, resetAt: null }, limitedUntil: null });
    await legacy.table("cache").put({ id: "stale", value: { order: ["scoring"] }, provider: "gemini", expiresAt: Date.now() + 60_000 });
    legacy.close();

    const migrated = new IntelligenceDb(name);
    try {
      await migrated.open();
      expect(migrated.tables.map((t) => t.name).sort()).toEqual(["cache", "config"]);
      expect(await migrated.cache.count()).toBe(0);
      const cfg = await readConfig(migrated);
      expect(cfg.preferred).toBe("chrome");
      expect(cfg.enabled).toBe(true);
      expect(hasPendingKeyMigrationNotice(cfg)).toBe(true);

      await dismissKeyMigrationNotice(migrated);
      expect(hasPendingKeyMigrationNotice(await readConfig(migrated))).toBe(false);
    } finally {
      await migrated.delete();
    }
  });

  it("does not show a key migration notice for fresh users without stored keys", async () => {
    const name = `pin-intelligence-fresh-${crypto.randomUUID()}`;
    const fresh = new IntelligenceDb(name);
    try {
      await fresh.open();
      const cfg = await readConfig(fresh);
      expect(hasPendingKeyMigrationNotice(cfg)).toBe(false);
    } finally {
      await fresh.delete();
    }
  });

  it("builds an unrestricted evidence-based ChatGPT prompt and blocks during tournament mode", async () => {
    const handoff = buildChatGptHandoff("season", [], [], null, "2026-06-01T12:00:00.000Z");
    expect(CHATGPT_BASE_URL).toBe("https://chatgpt.com/");
    expect(handoff.prompt).toContain("Summarize my season for my coach.");
    expect(handoff.prompt).toContain("Explain the sample sizes and relevant limits.");
    expect(handoff.prompt).not.toMatch(/two short sentences|no comma lists/i);
    expect(JSON.parse(handoff.prompt.slice(handoff.prompt.indexOf("{")))).toEqual(handoff.context);

    const tournament = await addRound(true);
    expect(() => buildChatGptHandoff("season", [tournament], [], null, "2026-06-01T12:00:00.000Z")).toThrow(/tournament/i);
  });
});
