import Dexie, { type Table } from "dexie";
import type { CloudProvider, ProviderId, UsageHeaders } from "./providers";

interface Config {
  id: "device";
  enabled: boolean;
  preferred: ProviderId;
  allowPaidFallback: boolean;
}
const DEFAULT: Config = { id: "device", enabled: false, preferred: "gemini", allowPaidFallback: false };
interface Credential { id: CloudProvider; key: string }
export interface Usage {
  id: ProviderId;
  day: string;
  requests: number;
  quota: UsageHeaders;
  limitedUntil: number | null;
}
interface CachedResult { id: string; value: unknown; provider: ProviderId; expiresAt: number }

class IntelligenceDb extends Dexie {
  config!: Table<Config, Config["id"]>;
  credentials!: Table<Credential, CloudProvider>;
  usage!: Table<Usage, ProviderId>;
  cache!: Table<CachedResult, string>;

  constructor() {
    super("pin-intelligence");
    this.version(1).stores({ config: "id", credentials: "id", usage: "id", cache: "id,provider,expiresAt" });
  }
}
export const aiDb = new IntelligenceDb();
export const today = () => new Date().toISOString().slice(0, 10);
export async function readConfig() { return (await aiDb.config.get("device")) ?? DEFAULT; }

export async function readIntelligenceSettings() {
  const [config, configured, usage] = await Promise.all([readConfig(), aiDb.credentials.toCollection().primaryKeys(), aiDb.usage.toArray()]);
  return { ...config, configured, usage };
}

export async function updateIntelligence(patch: Partial<Pick<Config, "enabled" | "preferred" | "allowPaidFallback">>) {
  await aiDb.transaction("rw", aiDb.config, aiDb.cache, async () => {
    await aiDb.config.put({ ...await readConfig(), ...patch });
    if (patch.enabled === false) await aiDb.cache.clear();
  });
}

export async function saveProviderKey(id: CloudProvider, key: string) {
  const value = key.trim();
  if (!value || value.length > 512 || !/^[!-~]+$/.test(value)) throw new Error("Enter a valid API key.");
  await aiDb.transaction("rw", aiDb.credentials, aiDb.usage, aiDb.cache, async () => {
    await aiDb.credentials.put({ id, key: value });
    await aiDb.usage.delete(id);
    await aiDb.cache.where("provider").equals(id).delete();
  });
}

export async function removeProviderKey(id: CloudProvider) {
  await aiDb.transaction("rw", aiDb.credentials, aiDb.cache, aiDb.usage, async () => {
    await aiDb.credentials.delete(id);
    await aiDb.cache.where("provider").equals(id).delete();
    await aiDb.usage.delete(id);
  });
}

export async function countRequest(id: ProviderId, quota: UsageHeaders, rateLimited: boolean, key?: string) {
  return aiDb.transaction("rw", aiDb.usage, aiDb.credentials, async () => {
    if (id !== "chrome" && (await aiDb.credentials.get(id))?.key !== key) return;
    const day = today();
    const previous = await aiDb.usage.get(id);
    await aiDb.usage.put({
      id, day, requests: (previous?.day === day ? previous.requests : 0) + 1, quota,
      limitedUntil: rateLimited ? Math.max(Date.now() + 1000, quota.resetAt ?? Date.now() + 60_000) : null
    });
  });
}
