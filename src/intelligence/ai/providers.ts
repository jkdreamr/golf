import type { Schema } from "./schema";

export const PROVIDERS = {
  gemini: { label: "Gemini", model: "gemini-3.8-flash", keyUrl: "https://aistudio.google.com/apikey", rate: "Free tier available", paid: false },
  openrouter: { label: "OpenRouter", model: "nvidia/nemotron-3.5-super-vl:free", keyUrl: "https://openrouter.ai/keys", rate: "50 free requests per day", paid: false },
  groq: { label: "Groq", model: "openai/gpt-oss-20b", keyUrl: "https://console.groq.com/keys", rate: "1,000 free requests per day", paid: false },
  openai: { label: "OpenAI", model: "gpt-6.1-terra", keyUrl: "https://platform.openai.com/api-keys", rate: "Billed by OpenAI", paid: true },
  anthropic: { label: "Anthropic", model: "claude-haiku-5-5", keyUrl: "https://platform.claude.com/settings/keys", rate: "Billed by Anthropic", paid: true },
  chrome: { label: "Chrome on-device", model: "Chrome Prompt API", keyUrl: null, rate: "Runs on this device", paid: false }
} as const;

export type ProviderId = keyof typeof PROVIDERS;
export type CloudProvider = Exclude<ProviderId, "chrome">;
export const providerIds = Object.keys(PROVIDERS) as ProviderId[];

export interface UsageHeaders {
  remaining: number | null;
  window: "minute" | "day" | "provider" | null;
  resetAt: number | null;
}
export const emptyHeaders: UsageHeaders = { remaining: null, window: null, resetAt: null };

export class ProviderError extends Error {
  constructor(message: string, readonly status: number, readonly quota: UsageHeaders) { super(message); }
}

type ChatOutput = { choices?: Array<{ message?: { content?: unknown } }> };
type TextPart = { type?: string; text?: string; thought?: boolean };
type ResponseData = ChatOutput & {
  candidates?: Array<{ content?: { parts?: TextPart[] } }>;
  output?: Array<{ type?: string; content?: TextPart[] }>;
  content?: TextPart[];
};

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
export async function chromeAvailability() {
  try { return await promptModel()?.availability(chromeLanguage) ?? "unavailable"; }
  catch { return "unavailable"; }
}

// Start create() synchronously on the settings button when the model needs user activation.
export function startChrome(signal?: AbortSignal) {
  return promptModel()?.create({ ...chromeLanguage, signal });
}

function headersFrom(id: CloudProvider, headers: Headers, now: number): UsageHeaders {
  const read = (name: string) => {
    const text = headers.get(name);
    return text !== null && /^\d+$/.test(text) ? Number(text) : null;
  };
  const isGroq = id === "groq";
  const remaining = read(id === "anthropic" ? "anthropic-ratelimit-requests-remaining" : "x-ratelimit-remaining-requests");
  const retry = headers.get("retry-after");
  const parsed = retry === null ? NaN : /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry);
  return {
    remaining,
    window: remaining === null ? null : isGroq ? "day" : id === "anthropic" ? "minute" : "provider",
    resetAt: Number.isFinite(parsed) ? parsed : null
  };
}

function cloudRequest(id: CloudProvider, key: string, text: string, schema: Schema) {
  const model = PROVIDERS[id].model;
  const auth = { Authorization: `Bearer ${key}` };
  const chat = {
    model, max_completion_tokens: 700, messages: [{ role: "user", content: text }],
    response_format: { type: "json_schema", json_schema: { name: "pin_result", strict: true, schema } }
  };
  switch (id) {
    case "gemini": return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      headers: { "x-goog-api-key": key },
      body: { contents: [{ parts: [{ text }] }], generationConfig: {
        maxOutputTokens: 700, thinkingConfig: { thinkingLevel: "LOW" },
        responseMimeType: "application/json", responseJsonSchema: schema
      } },
      read: (data: ResponseData) => data.candidates?.[0]?.content?.parts?.filter((part) => !part.thought).map((part) => part.text).join("")
    };
    case "openrouter": return {
      url: "https://openrouter.ai/api/v1/chat/completions", headers: auth,
      body: { ...chat, provider: { require_parameters: true, data_collection: "deny" } },
      read: (data: ResponseData) => data.choices?.[0]?.message?.content
    };
    case "groq": return {
      url: "https://api.groq.com/openai/v1/chat/completions", headers: auth,
      body: { ...chat, reasoning_effort: "low", reasoning_format: "hidden" },
      read: (data: ResponseData) => data.choices?.[0]?.message?.content
    };
    case "openai": return {
      url: "https://api.openai.com/v1/responses", headers: auth,
      body: { model, input: text, store: false, max_output_tokens: 700,
        text: { format: { type: "json_schema", name: "pin_result", strict: true, schema } } },
      read: (data: ResponseData) => data.output?.flatMap((item) => item.content ?? []).find((part) => part.type === "output_text")?.text
    };
    case "anthropic": return {
      url: "https://api.anthropic.com/v1/messages",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: { model, max_tokens: 700, messages: [{ role: "user", content: text }], output_config: { format: { type: "json_schema", schema } } },
      read: (data: ResponseData) => data.content?.find((part) => part.type === "text")?.text
    };
  }
}

export async function askProvider(id: ProviderId, key: string | undefined, prompt: string, schema: Schema, signal: AbortSignal,
  startedChrome?: ReturnType<typeof startChrome>): Promise<{ raw: string; quota: UsageHeaders }> {
  signal.throwIfAborted();
  if (id === "chrome") {
    const session = await (startedChrome ?? (await chromeAvailability() === "available" ? startChrome(signal) : undefined));
    if (!session) throw new ProviderError("The Chrome model is unavailable or needs setup.", 0, emptyHeaders);
    try {
      return { raw: await session.prompt(prompt, { responseConstraint: schema, signal }), quota: emptyHeaders };
    } finally { session.destroy(); }
  }
  const request = cloudRequest(id, key ?? "", prompt, schema);
  const headers = new Headers({ "Content-Type": "application/json" });
  for (const [name, value] of Object.entries(request.headers)) if (value) headers.set(name, value);
  const response = await fetch(request.url, {
    method: "POST", headers, body: JSON.stringify(request.body), signal, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer"
  });
  const quota = headersFrom(id, response.headers, Date.now());
  if (!response.ok) throw new ProviderError(
    response.status === 429 ? "Provider quota reached."
      : response.status === 401 || response.status === 403 ? "The provider did not accept this key or project."
      : "The provider could not complete the request.", response.status, quota
  );
  const raw = request.read(await response.json() as ResponseData);
  if (typeof raw !== "string" || !raw) throw new ProviderError("The response did not contain a complete draft.", response.status, quota);
  return { raw, quota };
}
