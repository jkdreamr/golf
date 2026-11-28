// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../data/database";
import { createRound, finishRound, saveHole } from "../../data/rounds";
import { evaluateGoal } from "../goals";
import { ai, testConnection } from "./service";
import { aiDb, removeProviderKey, saveProviderKey, updateIntelligence } from "./storage";
import { applyNoteDraft, emptyHole, golfTermsOnly, localNote, type NoteDraft } from "./note";

const geminiReply = (value: unknown) => Response.json({
  candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }]
});
const chatReply = (value: unknown) => Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
const addRound = (tournamentMode = false) => createRound({ courseName: "Private Pines", holeCount: 9, tournamentMode });
const hole = { ...emptyHole(1), score: 5, putts: 0, greenInRegulation: false };

beforeEach(async () => {
  await Promise.all([db.rounds.clear(), db.aggregateRounds.clear(), db.journalEntries.clear(), aiDb.config.clear(),
    aiDb.credentials.clear(), aiDb.usage.clear(), aiDb.cache.clear()]);
});
afterEach(() => vi.unstubAllGlobals());

describe("Pin Intelligence", () => {
  it("defaults to local and keeps full note text private without per-note consent", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const text = "Hole 1, scored 5, zero putts, no GIR.";
    expect(localNote(text).holes).toEqual([hole]);
    expect((await ai.parseNote(text)).state).toBe("off");
    await updateIntelligence({ enabled: true });
    await saveProviderKey("gemini", "test-key");
    const result = await ai.parseNote(text);
    expect(result.value?.journal?.body).toBe(text);
    expect(result.value?.holes).toEqual([hole]);
    expect(send).not.toHaveBeenCalled();
  });

  it("redacts Gemini text, caches successful drafts, and removes cached output with the key", async () => {
    await updateIntelligence({ enabled: true });
    await saveProviderKey("gemini", "test-key");
    const text = "Private Pines, Andrea, 415-555-4222, andrea@example.com. Hole 1, scored 5, zero putts, no GIR.";
    const send = vi.fn(async (_url: string, _init: RequestInit) => geminiReply({ holes: [hole], journalKind: "lesson" }));
    vi.stubGlobal("fetch", send);
    const opts = { allowCloudText: true };
    const [result, same] = await Promise.all([ai.parseNote(text, opts), ai.parseNote(text, opts)]);
    const payload = String(send.mock.calls[0][1].body);
    expect(result.value?.journal?.body).toBe(text);
    expect(same.source).toBe("gemini");
    expect(golfTermsOnly(text)).toContain("hole 1, scored 5, zero putts, no gir");
    expect(payload).not.toMatch(/pines|andrea|4222|example\.com/i);
    expect((await ai.parseNote(text, opts)).state).toBe("cached");
    expect(send).toHaveBeenCalledTimes(1);
    await removeProviderKey("gemini");
    expect(await aiDb.cache.count()).toBe(0);
    expect((await ai.parseNote(text, opts)).source).toBe("local");
  });

  it("switches providers once on quota errors, shows header information, and preserves verified facts", async () => {
    await updateIntelligence({ enabled: true });
    await saveProviderKey("gemini", "gemini-token");
    await saveProviderKey("groq", "groq-token");
    const send = vi.fn(async (url: string, _init: RequestInit) => url.includes("googleapis")
      ? new Response(null, { status: 429, headers: { "retry-after": "30", "x-ratelimit-remaining-requests": "0" } })
      : chatReply({ order: ["scoring", "penalties"] }));
    vi.stubGlobal("fetch", send);
    const round = await addRound();
    await saveHole(round.id, 0, { score: 5, putts: 0, penalties: 0 });
    await finishRound(round.id);
    const result = await ai.roundStory(round.id);
    expect(result.source).toBe("groq");
    expect(result.value).toMatch(/5 strokes across 1 scored hole.+0 penalty strokes across 1 hole/);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls.every(([, { body }]) => !String(body).includes("Private Pines"))).toBe(true);
    const quota = await aiDb.usage.get("gemini");
    expect(quota?.quota.remaining).toBe(0);
    expect(quota?.limitedUntil).toBeGreaterThan(Date.now());

    await saveHole(round.id, 0, { score: 6 });
    const changed = await ai.roundStory(round.id);
    expect(changed.state).toBe("generated");
    expect(changed.value).toContain("6 strokes");
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("rejects unverified narrative IDs and invented or malformed filter data", async () => {
    await updateIntelligence({ enabled: true });
    await saveProviderKey("gemini", "gemini-token");
    const send = vi.fn()
      .mockResolvedValueOnce(geminiReply({ order: ["invented"] }))
      .mockResolvedValueOnce(geminiReply({ kind: "lesson", text: "injected word", from: "2025-02-30", through: null }));
    vi.stubGlobal("fetch", send);
    const focus = evaluateGoal("three-putts", [], [], new Date());
    expect(await ai.focusRationale(focus)).toMatchObject({ state: "unavailable", value: expect.stringContaining("20 · 30 · 40 ft") });
    expect((await ai.searchToFilters("lessons about wedge", { allowCloudText: true })).value).toMatchObject({ kind: "lesson", text: "wedge" });
  });

  it("rejects model-suggested hole numbers or counts absent from the note", async () => {
    await updateIntelligence({ enabled: true });
    await saveProviderKey("gemini", "gemini-token");
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(geminiReply({ holes: [{ ...hole, hole: 4 }], journalKind: "note" }))
      .mockResolvedValueOnce(geminiReply({ holes: [{ ...hole, putts: 3 }], journalKind: "note" })));
    for (const text of ["Hole 1, scored 5, zero putts, no GIR.", "Hole 1, scored five, zero putts, no GIR."]) {
      const draft = await ai.parseNote(text, { allowCloudText: true });
      expect(draft.state).toBe("unavailable");
      expect(draft.value?.holes).toEqual([hole]);
    }
  });

  it("disables all requests and confirmed operations during a tournament", async () => {
    await updateIntelligence({ enabled: true });
    await saveProviderKey("gemini", "gemini-token");
    const tournament = await addRound(true);
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const focus = evaluateGoal("three-putts", [], [], new Date());
    const results = await Promise.all([
      ai.parseNote("Hello", { allowCloudText: true }), ai.roundStory(tournament.id),
      ai.searchToFilters("last week", { allowCloudText: true }),
      ai.recap({ from: "2025-01-01", through: "2025-12-31", period: "season" }), ai.focusRationale(focus)
    ]);
    expect(new Set(results.map(({ state }) => state))).toEqual(new Set(["tournament"]));
    await expect(testConnection("gemini")).rejects.toThrow(/tournament/);
    await expect(applyNoteDraft({ id: "draft", roundId: tournament.id, draft: { holes: [hole], journal: null } })).rejects.toThrow(/tournament/);
    expect(send).not.toHaveBeenCalled();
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
});
