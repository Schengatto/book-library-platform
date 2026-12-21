import type { ZodType } from "zod";
import type { Operation } from "#src/shared/http/route-set/operation";
import { convertRequestSchema, type JsonSchema } from "./convert-schema";

type ParameterLocation = "path" | "query" | "header";

export interface ParameterObject {
  name: string;
  in: ParameterLocation;
  required: boolean;
  schema: JsonSchema;
}

export function toOpenApiPath(fullPath: string): string {
  const withBraces = fullPath.replace(/:(\w+)/g, "{$1}");
  if (withBraces === "/" || !withBraces.endsWith("/")) return withBraces;
  return withBraces.slice(0, -1);
}

function propertiesOf(objectSchema: JsonSchema): Record<string, JsonSchema> {
  return (objectSchema.properties ?? {}) as Record<string, JsonSchema>;
}

function requiredNamesOf(objectSchema: JsonSchema): readonly string[] {
  return (objectSchema.required ?? []) as string[];
}

function parametersOfObject(objectSchema: JsonSchema, location: ParameterLocation, forceOptional: boolean): ParameterObject[] {
  const requiredNames = requiredNamesOf(objectSchema);
  return Object.entries(propertiesOf(objectSchema)).map(([name, schema]) => ({
    name,
    in: location,
    required: location === "path" || (!forceOptional && requiredNames.includes(name)),
    schema,
  }));
}

function firstOfEachName(parameters: readonly ParameterObject[]): ParameterObject[] {
  const seenNames = new Set<string>();
  return parameters.filter((parameter) => {
    if (seenNames.has(parameter.name)) return false;
    seenNames.add(parameter.name);
    return true;
  });
}

function parametersOfSchema(schema: ZodType | undefined, location: ParameterLocation): ParameterObject[] {
  if (!schema) return [];
  const converted = convertRequestSchema(schema);
  const alternatives = converted.anyOf as JsonSchema[] | undefined;
  if (!alternatives) return parametersOfObject(converted, location, false);
  return firstOfEachName(alternatives.flatMap((alternative) => parametersOfObject(alternative, location, true)));
}

export function parametersOf(operation: Operation): ParameterObject[] {
  return [
    ...parametersOfSchema(operation.params, "path"),
    ...parametersOfSchema(operation.query, "query"),
    ...parametersOfSchema(operation.documentedHeaders, "header"),
  ];
}
