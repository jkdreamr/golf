export type Schema =
  | { type: "object"; properties: Record<string, Schema>; required: string[]; additionalProperties: false }
  | { type: "array"; items: Schema }
  | { type: "string"; enum?: readonly string[] }
  | { type: "integer" | "boolean" | "null" }
  | { anyOf: Schema[] };

export function object(properties: Record<string, Schema>): Schema {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}
export function nullable(property: Schema): Schema {
  return { anyOf: [property, { type: "null" }] };
}
export function matches(schema: Schema, value: unknown): boolean {
  if ("anyOf" in schema) return schema.anyOf.some((option) => matches(option, value));
  switch (schema.type) {
    case "null": return value === null;
    case "string": return typeof value === "string" && (!schema.enum || schema.enum.includes(value));
    case "boolean": return typeof value === "boolean";
    case "integer": return Number.isSafeInteger(value);
    case "array": return Array.isArray(value) && value.every((item) => matches(schema.items, item));
    case "object": {
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      const record = value as Record<string, unknown>;
      return Object.keys(record).length === schema.required.length
        && schema.required.every((key) => Object.hasOwn(record, key) && matches(schema.properties[key], record[key]));
    }
  }
}

export function decode(schema: Schema, raw: string): unknown {
  if (raw.length > 16_000) throw new Error("The model response was too large.");
  const value: unknown = JSON.parse(raw);
  if (!matches(schema, value)) throw new Error("The model response did not match the requested format.");
  return value;
}
