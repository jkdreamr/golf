import type { Schema } from "./schema";

export const PROVIDERS = {
  chrome: { label: "Chrome on-device", model: "Chrome Prompt API", rate: "Runs on this device" }
} as const;

export type ProviderId = keyof typeof PROVIDERS;
export const providerIds = Object.keys(PROVIDERS) as ProviderId[];

export type ChromeAvailability = "available" | "downloadable" | "downloading" | "unavailable";

export class ProviderError extends Error {
  constructor(message: string, readonly status = 0) { super(message); }
}

interface PromptModel {
  availability(options: object): Promise<string>;
  create(options: object): Promise<{
    prompt(text: string, options: object): Promise<string>;
    destroy(): void;
  }>;
}

const chromeLanguage = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }]
};

function promptModel() {
  return (globalThis as typeof globalThis & { LanguageModel?: PromptModel }).LanguageModel;
}

export async function chromeAvailability(): Promise<ChromeAvailability> {
  try {
    const status = await promptModel()?.availability(chromeLanguage);
    if (status === "available" || status === "downloadable" || status === "downloading") return status;
    return "unavailable";
  } catch {
    return "unavailable";
  }
}

// Start create() synchronously on a user click when the model needs user activation.
export function startChrome(signal?: AbortSignal) {
  return promptModel()?.create({ ...chromeLanguage, signal });
}

export async function askChrome(
  prompt: string,
  schema: Schema,
  signal: AbortSignal,
  startedChrome?: ReturnType<typeof startChrome>
): Promise<{ raw: string }> {
  signal.throwIfAborted();
  const session = await (startedChrome ?? (await chromeAvailability() === "available" ? startChrome(signal) : undefined));
  if (!session) throw new ProviderError("Chrome on-device AI is unavailable in this browser.");
  try {
    const raw = await session.prompt(prompt, { responseConstraint: schema, signal });
    if (typeof raw !== "string" || !raw) throw new ProviderError("The on-device model did not return a complete draft.");
    return { raw };
  } finally {
    session.destroy();
  }
}
