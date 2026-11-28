// @vitest-environment node
import { expect, it } from "vitest";
import { askProvider } from "./providers";
import { decode, object } from "./schema";

const key = (globalThis as typeof globalThis & { process?: { env: Record<string, string | undefined> } }).process?.env.GEMINI_API_KEY;

it.skipIf(!key)("Gemini's configured free Flash model accepts Pin's structured request", async () => {
  const schema = object({ ready: { type: "boolean" } });
  const { raw } = await askProvider("gemini", key,
    "Return an object containing ready: true.", schema, AbortSignal.timeout(12_000));
  expect(decode(schema, raw)).toEqual({ ready: true });
}, 15_000);
