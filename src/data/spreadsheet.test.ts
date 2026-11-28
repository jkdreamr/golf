import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { utils, writeFile } from "xlsx";
import { db } from "./database";
import { defaultMapping, exportSheet, importRounds, previewImport } from "./spreadsheet";

vi.mock("xlsx", async (load) => ({ ...await load<typeof import("xlsx")>(), writeFile: vi.fn() }));

const headers = ["Course", "Date", "Tee", "Holes", "Hole", "Score", "GIR", "Penalties", "Warm-up"];
const mapping = defaultMapping(headers);
const row = ["Pine Ridge", "2025-03-05", "Blue", 9, 1, 4, false, 0, "Short game"];

describe("spreadsheet import", () => {
  beforeEach(() => db.open());
  afterEach(() => db.delete());

  it("retains custom cells and distinguishes false, zero and absent outcomes", () => {
    const result = previewImport({ headers, rows: [row] }, mapping);
    expect(result.errors).toEqual([]);
    expect(result.rounds[0].holes[0]).toMatchObject({ score: 4, penalties: 0, greenInRegulation: false, customValues: { "import:8:Warm-up": "Short game" } });
    expect(result.rounds[0].holes[1]).toMatchObject({ played: false, penalties: null, greenInRegulation: null });
  });

  it("reports invalid and repeated holes before committing", () => {
    const result = previewImport({ headers, rows: [row, row, ["Pine Ridge", "2025-03-05", "Blue", 9, 10, 4]] }, mapping);
    expect(result.errors).toEqual(["Row 3: Duplicate hole in this round.", "Row 4: Hole exceeds round length."]);
  });

  it("treats date-only entries as local calendar dates and rejects rollover dates", () => {
    const rows = [row, ["Pine Ridge", "2025-02-30", "Blue", 9, 1, 4]];
    const result = previewImport({ headers, rows }, mapping);
    expect(result.errors).toEqual(["Row 3: Course, valid date and hole number are required."]);
    const date = new Date(result.rounds[0].startedAt);
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2025, 2, 5]);
  });

  it("adds a round once across repeated imports", async () => {
    const sheet = { headers, rows: [row] };
    await expect(importRounds(previewImport(sheet, mapping).rounds)).resolves.toEqual({ added: 1, skipped: 0 });
    await expect(importRounds(previewImport(sheet, mapping).rounds)).resolves.toEqual({ added: 0, skipped: 1 });
    expect(await db.rounds.count()).toBe(1);
  });

  it("skips a date-only reimport of a live round played on the same local day", async () => {
    const [round] = previewImport({ headers, rows: [row] }, mapping).rounds;
    const startedAt = new Date(2025, 2, 5, 23, 45).toISOString();
    await db.rounds.add({ ...round, startedAt });
    await expect(importRounds(previewImport({ headers, rows: [row] }, mapping).rounds)).resolves.toEqual({ added: 0, skipped: 1 });
    expect(await db.rounds.count()).toBe(1);
  });

  it("imports distinct times on the same day together without round IDs", async () => {
    const first = [...row];
    const second = [...row];
    first[1] = "2025-03-05T09:00:00";
    second[1] = "2025-03-05T16:00:00";
    const preview = () => previewImport({ headers, rows: [first, second] }, mapping);
    expect(preview().rounds).toHaveLength(2);
    await expect(importRounds(preview().rounds)).resolves.toEqual({ added: 2, skipped: 0 });
    await expect(importRounds(preview().rounds)).resolves.toEqual({ added: 0, skipped: 2 });
  });

  it("exports formula-like custom headers as CSV text", async () => {
    const customHeaders = [...headers, " =1+1"];
    const result = previewImport({ headers: customHeaders, rows: [[...row, "=2+2"]] }, defaultMapping(customHeaders));
    await exportSheet(result.rounds, "csv");
    const workbook = vi.mocked(writeFile).mock.calls.at(-1)![0];
    const [head, cells] = utils.sheet_to_json<string[]>(workbook.Sheets.Rounds, { header: 1 });
    expect(head.at(-1)).toBe("' =1+1");
    expect(cells.at(-1)).toBe("'=2+2");
  });

  it("round-trips distinct rounds with identical dates, courses, tees and lengths", async () => {
    const [first] = previewImport({ headers, rows: [row] }, mapping).rounds;
    const second = { ...first, id: crypto.randomUUID(), holes: first.holes.map((hole, index) => index === 0 ? { ...hole, score: 5 } : hole) };
    await exportSheet([first, second], "xlsx");
    const workbook = vi.mocked(writeFile).mock.calls.at(-1)![0];
    const [head, ...rows] = utils.sheet_to_json<(string | number | boolean | null)[]>(workbook.Sheets.Rounds, { header: 1, defval: null });
    const sheet = { headers: head.map(String), rows };
    const preview = previewImport(sheet, defaultMapping(sheet.headers));
    expect(preview.errors).toEqual([]);
    expect(preview.rounds.map((round) => round.holes[0].score)).toEqual([4, 5]);
    await expect(importRounds(preview.rounds)).resolves.toEqual({ added: 2, skipped: 0 });
    await expect(importRounds(previewImport(sheet, defaultMapping(sheet.headers)).rounds)).resolves.toEqual({ added: 0, skipped: 2 });
  });

  it("joins an untagged hole to the only identified round with matching details", () => {
    const head = [...headers, "Pin Round ID"];
    const tagged = [...row, "pin:saved-round"];
    const untagged = [row[0], row[1], row[2], 9, 2, 5];
    for (const rows of [[tagged, untagged], [untagged, tagged]]) {
      const preview = previewImport({ headers: head, rows }, defaultMapping(head));
      expect(preview.errors).toEqual([]);
      expect(preview.rounds).toHaveLength(1);
      expect(preview.rounds[0].id).toBe("saved-round");
      expect(preview.rounds[0].holes.slice(0, 2).map((hole) => hole.score)).toEqual([4, 5]);
    }
  });

  it("round-trips saved putts above strokes and warns without changing the values", async () => {
    const [round] = previewImport({ headers, rows: [row] }, mapping).rounds;
    round.holes[0].putts = 5;
    await exportSheet([round], "xlsx");
    const workbook = vi.mocked(writeFile).mock.calls.at(-1)![0];
    const [head, ...rows] = utils.sheet_to_json<(string | number | boolean | null)[]>(workbook.Sheets.Rounds, { header: 1, defval: null });
    const sheet = { headers: head.map(String), rows };
    const preview = previewImport(sheet, defaultMapping(sheet.headers));
    expect(preview.errors).toEqual([]);
    expect(preview.warnings).toEqual(["Row 2: Putts exceed strokes. Both values will be kept."]);
    await expect(importRounds(preview.rounds)).resolves.toEqual({ added: 1, skipped: 0 });
    expect((await db.rounds.get(round.id))?.holes[0]).toMatchObject({ score: 4, putts: 5 });
  });
});
