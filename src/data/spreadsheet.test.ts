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

  it("adds a round once across repeated imports", async () => {
    const sheet = { headers, rows: [row] };
    await expect(importRounds(previewImport(sheet, mapping).rounds)).resolves.toEqual({ added: 1, skipped: 0 });
    await expect(importRounds(previewImport(sheet, mapping).rounds)).resolves.toEqual({ added: 0, skipped: 1 });
    expect(await db.rounds.count()).toBe(1);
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
});
