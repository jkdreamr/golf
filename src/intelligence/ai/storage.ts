import Dexie, { type Table } from "dexie";
import type { ProviderId } from "./providers";

export interface IntelligenceConfig {
  id: "device";
  enabled: boolean;
  preferred: ProviderId;
  migratedLegacyKeys?: boolean;
  keyMigrationDismissed?: boolean;
}

const DEFAULT: IntelligenceConfig = {
  id: "device",
  enabled: false,
  preferred: "chrome"
};

interface CachedResult {
  id: string;
  value: unknown;
  provider: ProviderId;
  expiresAt: number;
}

class IntelligenceDb extends Dexie {
  config!: Table<IntelligenceConfig, IntelligenceConfig["id"]>;
  cache!: Table<CachedResult, string>;

  constructor(name = "pin-intelligence") {
    super(name);
    this.version(1).stores({
      config: "id",
      credentials: "id",
      usage: "id",
      cache: "id,provider,expiresAt"
    });
    this.version(2)
      .stores({
        config: "id",
        credentials: "id",
        usage: "id",
        cache: "id,provider,expiresAt"
      })
      .upgrade(async (tx) => {
        const legacyKeyCount = await tx.table("credentials").count();
        await tx.table("credentials").clear();
        await tx.table("usage").clear();
        await tx.table("cache").clear();
        const existing = await tx.table("config").get("device") as Partial<IntelligenceConfig> | undefined;
        await tx.table("config").put({
          id: "device",
          enabled: existing?.enabled ?? false,
          preferred: "chrome",
          migratedLegacyKeys: legacyKeyCount > 0 || existing?.migratedLegacyKeys === true,
          keyMigrationDismissed: legacyKeyCount > 0 ? false : existing?.keyMigrationDismissed === true
        });
      });
    this.version(3).stores({
      config: "id",
      credentials: null,
      usage: null,
      cache: "id,provider,expiresAt"
    });
  }
}

export const aiDb = new IntelligenceDb();
export { IntelligenceDb };

export async function readConfig(database: IntelligenceDb = aiDb): Promise<IntelligenceConfig> {
  const stored = await database.config.get("device");
  if (!stored) return DEFAULT;
  return {
    id: "device",
    enabled: stored.enabled === true,
    preferred: "chrome",
    migratedLegacyKeys: stored.migratedLegacyKeys === true,
    keyMigrationDismissed: stored.keyMigrationDismissed === true
  };
}

export async function readIntelligenceSettings(database: IntelligenceDb = aiDb) {
  return readConfig(database);
}

export function hasPendingKeyMigrationNotice(settings: Pick<IntelligenceConfig, "migratedLegacyKeys" | "keyMigrationDismissed"> | undefined): boolean {
  return settings?.migratedLegacyKeys === true && settings.keyMigrationDismissed !== true;
}

export async function updateIntelligence(
  patch: Partial<Pick<IntelligenceConfig, "enabled" | "keyMigrationDismissed">>,
  database: IntelligenceDb = aiDb
) {
  await database.transaction("rw", database.config, database.cache, async () => {
    await database.config.put({ ...await readConfig(database), ...patch, id: "device", preferred: "chrome" });
    if (patch.enabled === false) await database.cache.clear();
  });
}

export async function dismissKeyMigrationNotice(database: IntelligenceDb = aiDb) {
  await updateIntelligence({ keyMigrationDismissed: true }, database);
}
