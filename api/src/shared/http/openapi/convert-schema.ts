import { z, type ZodType } from "zod";

export type JsonSchema = Record<string, unknown>;
export type ComponentSchemas = Record<string, JsonSchema>;

const localDefinitionPrefix = "#/$defs/";
const componentPrefix = "#/components/schemas/";
const droppedKeys = new Set(["$schema", "$id", "$defs"]);

function isPlainObject(value: unknown): value is JsonSchema {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanValue(value: unknown, refTarget: (name: string) => unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => cleanValue(item, refTarget));
  if (!isPlainObject(value)) return value;
  return cleanNode(value, refTarget);
}

function isSafeIntegerBound(key: string, value: unknown): boolean {
  return (key === "minimum" && value === Number.MIN_SAFE_INTEGER) || (key === "maximum" && value === Number.MAX_SAFE_INTEGER);
}

function isDroppedKey(node: JsonSchema, key: string, value: unknown): boolean {
  if (droppedKeys.has(key)) return true;
  if (key === "pattern" && typeof node.format === "string") return true;
  return node.type === "integer" && isSafeIntegerBound(key, value);
}

function cleanNode(node: JsonSchema, refTarget: (name: string) => unknown): unknown {
  const ref = node.$ref;
  if (typeof ref === "string" && ref.startsWith(localDefinitionPrefix)) {
    return refTarget(ref.slice(localDefinitionPrefix.length));
  }
  const entries = Object.entries(node)
    .filter(([key, value]) => !isDroppedKey(node, key, value))
    .map(([key, value]) => [key, cleanValue(value, refTarget)]);
  return Object.fromEntries(entries);
}

function definitionsOf(converted: JsonSchema): Record<string, unknown> {
  return isPlainObject(converted.$defs) ? converted.$defs : {};
}

export function convertRequestSchema(schema: ZodType): JsonSchema {
  const converted = z.toJSONSchema(schema, { io: "input" }) as JsonSchema;
  const definitions = definitionsOf(converted);
  const inline = (name: string): unknown => cleanValue(definitions[name], inline);
  return cleanNode(converted, inline) as JsonSchema;
}

export function convertResponseSchema(schema: ZodType, components: ComponentSchemas): JsonSchema {
  const converted = z.toJSONSchema(schema, { io: "output" }) as JsonSchema;
  const toComponentRef = (name: string): JsonSchema => ({ $ref: componentPrefix + name });
  for (const [name, definition] of Object.entries(definitionsOf(converted))) {
    components[name] = cleanValue(definition, toComponentRef) as JsonSchema;
  }
  return cleanNode(converted, toComponentRef) as JsonSchema;
}
