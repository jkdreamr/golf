import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "./database";
import { defaultMapping, importRounds, previewImport } from "./spreadsheet";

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
});
